from __future__ import annotations

import io
import json
import wave
from pathlib import Path

import numpy as np
import pytest
from fastapi.testclient import TestClient

from app.config import REGISTRY_PATH
from app.engines.hub import EngineHub
from app.main import create_app
from app.registry import INSTALL_MARKER, load_registry


class StubASR:
    """No weights, no ffmpeg model: proves the API layer on its own."""

    def __init__(self, spec):
        self.spec = spec
        self.loaded_from = None

    def load(self, model_dir: str, device: str) -> None:
        self.loaded_from = Path(model_dir).name

    def transcribe(self, audio_16k: np.ndarray, lang: str) -> str:
        return f"stub {lang} {len(audio_16k)}"

    def unload(self) -> None:
        pass


class StubMT:
    def __init__(self, spec):
        self.spec = spec

    def load(self, model_dir: str, device: str) -> None:
        pass

    def translate(self, text: str, src: str, tgt: str) -> str:
        return f"{src}->{tgt}:{text}"

    def unload(self) -> None:
        pass


def wav_bytes(seconds: float = 1.0, sample_rate: int = 16_000) -> bytes:
    samples = np.zeros(int(seconds * sample_rate), dtype="<i2")
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as handle:
        handle.setnchannels(1)
        handle.setsampwidth(2)
        handle.setframerate(sample_rate)
        handle.writeframes(samples.tobytes())
    return buffer.getvalue()


@pytest.fixture()
def client(tmp_path: Path) -> TestClient:
    registry = load_registry(REGISTRY_PATH)
    installed = tmp_path / "whisper-tiny"
    installed.mkdir()
    asr_spec = registry.get("whisper-tiny")
    (installed / INSTALL_MARKER).write_text(
        json.dumps({"repo": asr_spec.repo, "revision": asr_spec.revision}), encoding="utf-8"
    )
    mt = tmp_path / "nllb-600m"
    mt.mkdir()
    mt_spec = registry.get("nllb-600m")
    (mt / INSTALL_MARKER).write_text(
        json.dumps({"repo": mt_spec.repo, "revision": mt_spec.revision}), encoding="utf-8"
    )

    hub = EngineHub(asr_factory=StubASR, translator_factory=StubMT)
    app = create_app(registry=registry, models_dir=tmp_path, hub=hub, warmup=False)
    with TestClient(app) as test_client:
        yield test_client


def test_index_responds(client):
    response = client.get("/")
    assert response.status_code == 200
    assert "Afriscribe" in response.text


def test_languages(client):
    response = client.get("/api/languages")
    assert response.status_code == 200
    langs = {item["code"]: item for item in response.json()}
    assert {"tsn", "swa", "sot", "eng", "fra", "nld"} <= set(langs)
    assert langs["tsn"]["model_count"] >= 2


def test_models_filtered_by_language(client):
    response = client.get("/api/models", params={"lang": "tsn"})
    assert response.status_code == 200
    ids = {m["id"] for m in response.json()}
    assert "whisper-turbo-tsn" in ids
    assert "sunflower-asr" in ids
    assert "whisper-small" not in ids  # whisper never supported Setswana


def test_models_filtered_by_task(client):
    response = client.get("/api/models", params={"task": "translate"})
    ids = {m["id"] for m in response.json()}
    assert ids == {"nllb-600m"}


def test_models_rejects_bad_task(client):
    assert client.get("/api/models", params={"task": "tts"}).status_code == 400


def test_model_public_shape(client):
    item = next(m for m in client.get("/api/models").json() if m["id"] == "whisper-tiny")
    assert item["installed"] is True
    assert item["license"] == "apache-2.0"
    assert item["metrics"]["wer"]["swa"] == 100.9
    assert item["languages"][0]["code"] == "eng"


def test_transcribe_ok(client):
    response = client.post(
        "/api/transcribe",
        files={"audio": ("clip.wav", wav_bytes(), "audio/wav")},
        data={"model_id": "whisper-tiny", "lang": "swa"},
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["raw"]["text"] == "stub swa 16000"
    assert body["denoised"] is False
    assert body["cleaned"] is None
    assert body["device"] == "cpu"
    assert body["raw"]["duration_s"] == pytest.approx(1.0, abs=0.01)
    assert set(body["raw"]["timings"]) >= {"decode", "asr", "total"}
    assert body["raw"]["timings"]["asr"] >= 0


def test_transcribe_rejects_language_the_model_cannot_do(client):
    response = client.post(
        "/api/transcribe",
        files={"audio": ("clip.wav", wav_bytes(), "audio/wav")},
        data={"model_id": "whisper-tiny", "lang": "tsn"},
    )
    assert response.status_code == 400
    assert "does not support tsn" in response.json()["detail"]


def test_transcribe_requires_download(client):
    response = client.post(
        "/api/transcribe",
        files={"audio": ("clip.wav", wav_bytes(), "audio/wav")},
        data={"model_id": "whisper-small", "lang": "swa"},
    )
    assert response.status_code == 409
    assert "not downloaded" in response.json()["detail"]


def test_transcribe_unknown_model(client):
    response = client.post(
        "/api/transcribe",
        files={"audio": ("clip.wav", wav_bytes(), "audio/wav")},
        data={"model_id": "nope", "lang": "swa"},
    )
    assert response.status_code == 404


def test_transcribe_rejects_empty_and_garbage(client):
    empty = client.post(
        "/api/transcribe",
        files={"audio": ("clip.wav", b"", "audio/wav")},
        data={"model_id": "whisper-tiny", "lang": "swa"},
    )
    assert empty.status_code == 400

    garbage = client.post(
        "/api/transcribe",
        files={"audio": ("clip.wav", b"not audio at all", "audio/wav")},
        data={"model_id": "whisper-tiny", "lang": "swa"},
    )
    assert garbage.status_code == 400


def test_denoise_is_not_wired_yet(client):
    response = client.post(
        "/api/transcribe",
        files={"audio": ("clip.wav", wav_bytes(), "audio/wav")},
        data={"model_id": "whisper-tiny", "lang": "swa", "denoise": "true", "compare": "true"},
    )
    assert response.status_code == 501


def test_status_and_delete(client):
    status = client.get("/api/models/whisper-tiny/status").json()
    assert status["state"] == "ready"
    assert status["percent"] == 100

    deleted = client.delete("/api/models/whisper-tiny")
    assert deleted.status_code == 200
    assert deleted.json()["deleted"] is True
    assert client.get("/api/models/whisper-tiny/status").json()["state"] == "idle"


def test_download_gated_without_token(client, monkeypatch):
    monkeypatch.delenv("HF_TOKEN", raising=False)
    monkeypatch.delenv("HUGGING_FACE_HUB_TOKEN", raising=False)
    response = client.post("/api/models/sunflower-asr/download")
    assert response.status_code == 409
    assert "gated" in response.json()["detail"].lower()


def test_translate_ok(client):
    response = client.post(
        "/api/translate",
        json={"text": "Dumelang", "src": "tsn", "tgt": "eng", "model_id": "nllb-600m"},
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["translation"] == "tsn->eng:Dumelang"
    assert body["timings"]["translate"] >= 0
    assert body["src"] == "tsn" and body["tgt"] == "eng"


def test_translate_rejects_unsupported_language(client):
    response = client.post(
        "/api/translate",
        json={"text": "Sawubona", "src": "zul", "tgt": "eng", "model_id": "nllb-600m"},
    )
    assert response.status_code == 400
    assert "does not support zul" in response.json()["detail"]


def test_translate_rejects_same_language(client):
    response = client.post(
        "/api/translate",
        json={"text": "x", "src": "eng", "tgt": "eng", "model_id": "nllb-600m"},
    )
    assert response.status_code == 400


def test_translate_rejects_empty_text(client):
    response = client.post(
        "/api/translate",
        json={"text": "", "src": "tsn", "tgt": "eng", "model_id": "nllb-600m"},
    )
    assert response.status_code == 422  # pydantic min_length


def test_translate_rejects_asr_model(client):
    response = client.post(
        "/api/translate",
        json={"text": "x", "src": "eng", "tgt": "fra", "model_id": "whisper-tiny"},
    )
    assert response.status_code == 400


def test_translate_requires_download(tmp_path: Path):
    registry = load_registry(REGISTRY_PATH)
    hub = EngineHub(asr_factory=StubASR, translator_factory=StubMT)
    app = create_app(registry=registry, models_dir=tmp_path, hub=hub, warmup=False)
    with TestClient(app) as empty:
        response = empty.post(
            "/api/translate",
            json={"text": "x", "src": "tsn", "tgt": "eng", "model_id": "nllb-600m"},
        )
    assert response.status_code == 409
    assert "not downloaded" in response.json()["detail"]
