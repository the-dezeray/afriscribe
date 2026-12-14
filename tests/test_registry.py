from __future__ import annotations

import json
from pathlib import Path

import pytest

from app.config import REGISTRY_PATH
from app.registry import RegistryError, load_registry


def test_real_registry_is_valid():
    reg = load_registry(REGISTRY_PATH)
    assert len(reg) >= 7

    ids = [m.id for m in reg]
    assert len(ids) == len(set(ids))

    for model in reg:
        assert model.repo.count("/") == 1
        assert len(model.revision) == 40
        assert model.size_mb > 0
        assert model.license
        assert model.allow_patterns
        assert model.languages
        assert model.source.startswith("https://huggingface.co/")

    asr = reg.filter(task="asr")
    mt = reg.filter(task="translate")
    assert asr and mt
    assert all(m.task == "asr" for m in asr)
    assert all(m.task == "translate" for m in mt)


def test_registry_declares_expected_models():
    reg = load_registry(REGISTRY_PATH)
    for model_id in [
        "whisper-tiny",
        "whisper-small",
        "whisper-turbo-tsn",
        "sunflower-asr",
        "sauti-nemo",
        "nllb-600m",
    ]:
        assert reg.get(model_id).id == model_id

    # Gated flags must match reality: these two need accepted terms.
    assert reg.get("sunflower-asr").gated is True
    assert reg.get("sauti-nemo").gated is True
    assert reg.get("whisper-tiny").gated is False

    # Stock Whisper must not claim Setswana support.
    assert reg.get("whisper-small").language("tsn") is None
    assert reg.get("whisper-turbo-tsn").language("tsn") is not None


def test_languages_endpoint_shape():
    reg = load_registry(REGISTRY_PATH)
    langs = reg.languages()
    codes = {l["code"] for l in langs}
    assert {"tsn", "swa", "sot", "eng", "fra", "nld"} <= codes
    tsn = next(l for l in langs if l["code"] == "tsn")
    assert tsn["label"] == "Setswana"
    assert tsn["model_count"] >= 2
    assert "asr" in tsn["tasks"]


def test_filters_do_not_mix_tasks():
    reg = load_registry(REGISTRY_PATH)
    swahili = reg.filter(lang="swa")
    assert all(m.language("swa") for m in swahili)
    assert reg.filter(lang="nld", task="translate")[0].id == "nllb-600m"
    assert reg.filter(lang="tsn", task="translate")[0].id == "nllb-600m"


def _write(tmp_path: Path, models: list[dict]) -> Path:
    path = tmp_path / "models.json"
    path.write_text(json.dumps({"models": models}), encoding="utf-8")
    return path


def _good_entry() -> dict:
    return {
        "id": "demo",
        "name": "Demo",
        "task": "asr",
        "engine": "whisper_hf",
        "repo": "openai/whisper-tiny",
        "revision": "169d4a4341b33bc18d8881c4b69c2e104e1cc0af",
        "languages": [{"code": "eng", "label": "English"}],
        "size_mb": 155,
        "device": "cpu",
        "license": "apache-2.0",
        "gated": False,
        "allow_patterns": ["config.json", "model.safetensors"],
        "notes": "",
        "metrics": {},
        "source": "https://huggingface.co/openai/whisper-tiny",
    }


@pytest.mark.parametrize(
    "mutate, needle",
    [
        (lambda e: e.update(id="Bad/Id"), "bad id"),
        (lambda e: e.update(task="tts"), "task must be"),
        (lambda e: e.update(engine="nllb"), "cannot serve task"),
        (lambda e: e.update(revision="main"), "pinned commit sha"),
        (lambda e: e.update(languages=[]), "non-empty list"),
        (lambda e: e["languages"].append({"code": "eng", "label": "English"}), "duplicate language"),
        (lambda e: e.update(allow_patterns=[]), "allow_patterns"),
        (lambda e: e.update(gated="yes"), "gated must be"),
        (lambda e: e.update(license=""), "license is required"),
        (lambda e: e.update(size_mb=0), "size_mb"),
        (lambda e: e.update(device="tpu"), "device must be"),
        (lambda e: e["languages"][0].update(token_id=-3), "token_id"),
    ],
)
def test_registry_rejects_bad_entries(tmp_path, mutate, needle):
    entry = _good_entry()
    mutate(entry)
    with pytest.raises(RegistryError) as excinfo:
        load_registry(_write(tmp_path, [entry]))
    assert needle in str(excinfo.value)


def test_registry_rejects_duplicate_ids(tmp_path):
    first, second = _good_entry(), _good_entry()
    second["repo"] = "openai/whisper-small"
    with pytest.raises(RegistryError, match="duplicate id"):
        load_registry(_write(tmp_path, [first, second]))


def test_registry_rejects_broken_json(tmp_path):
    path = tmp_path / "models.json"
    path.write_text("{not json", encoding="utf-8")
    with pytest.raises(RegistryError, match="not valid JSON"):
        load_registry(path)


def test_stale_marker_is_not_installed(tmp_path):
    import json

    from app.registry import INSTALL_MARKER

    registry = load_registry(REGISTRY_PATH)
    spec = registry.get("nllb-600m")
    target = tmp_path / spec.id
    target.mkdir()
    (target / INSTALL_MARKER).write_text(
        json.dumps({"repo": "facebook/nllb-200-distilled-600M", "revision": "f8d333a098d19b4fd9a8b18f94170487ad3f821d"}),
        encoding="utf-8",
    )
    assert spec.is_installed(tmp_path) is False

    (target / INSTALL_MARKER).write_text(
        json.dumps({"repo": spec.repo, "revision": spec.revision}), encoding="utf-8"
    )
    assert spec.is_installed(tmp_path) is True
