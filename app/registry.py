from __future__ import annotations

import json
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Any

ID_RE = re.compile(r"^[a-z0-9][a-z0-9._-]{0,63}$")
REPO_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]*/[A-Za-z0-9][A-Za-z0-9._-]*$")
REV_RE = re.compile(r"^[0-9a-f]{7,40}$")
LANG_RE = re.compile(r"^[a-z]{2,3}$")

# engine name -> task it can serve
ENGINES = {"whisper_hf": "asr", "nllb": "translate", "nllb_ct2": "translate", "nemo_asr": "asr"}
TASKS = {"asr", "translate"}
DEVICES = {"cpu", "gpu_recommended"}
INSTALL_MARKER = ".native-whisper.json"

# Primary country card for each supported language. Kept in one place so the
# country picker is easy to adjust without touching the frontend.
COUNTRY_BY_LANG = {
    "ach": {"name": "Uganda", "code": "ug"},
    "aeb": {"name": "Tunisia", "code": "tn"},
    "afr": {"name": "South Africa", "code": "za"},
    "aka": {"name": "Ghana", "code": "gh"},
    "amh": {"name": "Ethiopia", "code": "et"},
    "ara": {"name": "Egypt", "code": "eg"},
    "ary": {"name": "Morocco", "code": "ma"},
    "arz": {"name": "Egypt", "code": "eg"},
    "bam": {"name": "Mali", "code": "ml"},
    "bem": {"name": "Zambia", "code": "zm"},
    "dag": {"name": "Ghana", "code": "gh"},
    "dga": {"name": "Ghana", "code": "gh"},
    "dik": {"name": "South Sudan", "code": "ss"},
    "dyu": {"name": "Côte d'Ivoire", "code": "ci"},
    "eng": {"name": "United States", "code": "us"},
    "ewe": {"name": "Ghana", "code": "gh"},
    "fon": {"name": "Benin", "code": "bj"},
    "fra": {"name": "Senegal", "code": "sn"},
    "ful": {"name": "Nigeria", "code": "ng"},
    "hau": {"name": "Nigeria", "code": "ng"},
    "ibo": {"name": "Nigeria", "code": "ng"},
    "kab": {"name": "Algeria", "code": "dz"},
    "kam": {"name": "Kenya", "code": "ke"},
    "kbp": {"name": "Togo", "code": "tg"},
    "kea": {"name": "Cape Verde", "code": "cv"},
    "kik": {"name": "Kenya", "code": "ke"},
    "kin": {"name": "Rwanda", "code": "rw"},
    "kln": {"name": "Kenya", "code": "ke"},
    "kmb": {"name": "Angola", "code": "ao"},
    "knc": {"name": "Nigeria", "code": "ng"},
    "kon": {"name": "DR Congo", "code": "cd"},
    "kpo": {"name": "Togo", "code": "tg"},
    "kri": {"name": "Sierra Leone", "code": "sl"},
    "lin": {"name": "DR Congo", "code": "cd"},
    "lua": {"name": "DR Congo", "code": "cd"},
    "lug": {"name": "Uganda", "code": "ug"},
    "luo": {"name": "Kenya", "code": "ke"},
    "mas": {"name": "Kenya", "code": "ke"},
    "mlg": {"name": "Madagascar", "code": "mg"},
    "mos": {"name": "Burkina Faso", "code": "bf"},
    "nld": {"name": "Netherlands", "code": "nl"},
    "nso": {"name": "South Africa", "code": "za"},
    "nus": {"name": "South Sudan", "code": "ss"},
    "nya": {"name": "Malawi", "code": "mw"},
    "nyn": {"name": "Uganda", "code": "ug"},
    "orm": {"name": "Ethiopia", "code": "et"},
    "pcm": {"name": "Nigeria", "code": "ng"},
    "por": {"name": "Angola", "code": "ao"},
    "run": {"name": "Burundi", "code": "bi"},
    "sag": {"name": "Central African Republic", "code": "cf"},
    "sid": {"name": "Ethiopia", "code": "et"},
    "sna": {"name": "Zimbabwe", "code": "zw"},
    "sog": {"name": "Uganda", "code": "ug"},
    "som": {"name": "Somalia", "code": "so"},
    "sot": {"name": "Lesotho", "code": "ls"},
    "ssw": {"name": "Eswatini", "code": "sz"},
    "swa": {"name": "Tanzania", "code": "tz"},
    "taq": {"name": "Mali", "code": "ml"},
    "tir": {"name": "Ethiopia", "code": "et"},
    "tsn": {"name": "Botswana", "code": "bw"},
    "tso": {"name": "Mozambique", "code": "mz"},
    "tum": {"name": "Malawi", "code": "mw"},
    "twi": {"name": "Ghana", "code": "gh"},
    "tzm": {"name": "Morocco", "code": "ma"},
    "umb": {"name": "Angola", "code": "ao"},
    "ven": {"name": "South Africa", "code": "za"},
    "wal": {"name": "Ethiopia", "code": "et"},
    "wol": {"name": "Senegal", "code": "sn"},
    "xho": {"name": "South Africa", "code": "za"},
    "yor": {"name": "Nigeria", "code": "ng"},
    "zul": {"name": "South Africa", "code": "za"},
}


class RegistryError(ValueError):
    """models.json is missing, malformed, or contradicts itself."""


@dataclass(frozen=True)
class Language:
    code: str
    label: str
    token_id: int | None = None

    @classmethod
    def from_dict(cls, raw: dict[str, Any]) -> Language:
        return cls(code=raw["code"], label=raw["label"], token_id=raw.get("token_id"))


@dataclass(frozen=True)
class ModelSpec:
    id: str
    name: str
    task: str
    engine: str
    repo: str
    revision: str
    languages: tuple[Language, ...]
    size_mb: int
    device: str
    license: str
    gated: bool
    allow_patterns: tuple[str, ...]
    notes: str
    metrics: dict[str, Any]
    source: str

    def language(self, code: str) -> Language | None:
        return next((lang for lang in self.languages if lang.code == code), None)

    @property
    def dirname(self) -> str:
        return self.id

    def local_dir(self, models_dir: Path) -> Path:
        return models_dir / self.dirname

    def is_installed(self, models_dir: Path) -> bool:
        """A download only counts if its marker matches this exact repo+revision.

        Without the check, changing a registry entry (different repo, same id)
        leaves a stale marker that makes the app claim a model is ready when the
        files on disk are from something else.
        """
        marker = self.local_dir(models_dir) / INSTALL_MARKER
        if not marker.is_file():
            return False
        try:
            data = json.loads(marker.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            return False
        return data.get("repo") == self.repo and data.get("revision") == self.revision

    def public(self, models_dir: Path) -> dict[str, Any]:
        """Shape consumed by the web UI and API clients."""
        return {
            "id": self.id,
            "name": self.name,
            "task": self.task,
            "engine": self.engine,
            "size_mb": self.size_mb,
            "license": self.license,
            "installed": self.is_installed(models_dir),
            "device": self.device,
            "gated": self.gated,
            "notes": self.notes,
            "languages": [{"code": l.code, "label": l.label} for l in self.languages],
            "metrics": self.metrics,
            "repo": self.repo,
            "source": self.source,
        }


class Registry:
    def __init__(self, models: list[ModelSpec]):
        self._models = models
        self._by_id = {m.id: m for m in models}

    def __len__(self) -> int:
        return len(self._models)

    def __iter__(self):
        return iter(self._models)

    def get(self, model_id: str) -> ModelSpec:
        try:
            return self._by_id[model_id]
        except KeyError:
            raise KeyError(f"unknown model id: {model_id}") from None

    def filter(self, lang: str | None = None, task: str | None = None) -> list[ModelSpec]:
        out = self._models
        if task:
            out = [m for m in out if m.task == task]
        if lang:
            out = [m for m in out if any(l.code == lang for l in m.languages)]
        return sorted(out, key=lambda m: (m.task, -m.size_mb, m.id))

    def languages(self, models_dir: Path | None = None) -> list[dict[str, Any]]:
        """Languages that have at least one model, with ASR coverage counts."""
        buckets: dict[str, dict[str, Any]] = {}
        for model in self._models:
            for lang in model.languages:
                entry = buckets.setdefault(
                    lang.code,
                    {"code": lang.code, "label": lang.label, "model_count": 0, "installed": 0, "tasks": set()},
                )
                entry["model_count"] += 1
                entry["tasks"].add(model.task)
                if models_dir and model.is_installed(models_dir):
                    entry["installed"] += 1
        fallback = {"name": "", "code": ""}
        out = []
        for v in sorted(buckets.values(), key=lambda v: v["label"].lower()):
            country = COUNTRY_BY_LANG.get(v["code"], fallback)
            out.append(
                {
                    **v,
                    "tasks": sorted(v["tasks"]),
                    "country": country["name"],
                    "country_code": country["code"],
                }
            )
        return out


def _err(errors: list[str], model_id: str | None, message: str) -> None:
    errors.append(f"{model_id or '<entry>'}: {message}")


def _validate_languages(raw: Any, model_id: str, errors: list[str]) -> tuple[Language, ...]:
    if not isinstance(raw, list) or not raw:
        _err(errors, model_id, "languages must be a non-empty list")
        return ()
    seen: set[str] = set()
    out: list[Language] = []
    for item in raw:
        if not isinstance(item, dict):
            _err(errors, model_id, "each language must be an object")
            continue
        code, label = item.get("code"), item.get("label")
        if not isinstance(code, str) or not LANG_RE.match(code):
            _err(errors, model_id, f"bad language code: {code!r}")
            continue
        if code in seen:
            _err(errors, model_id, f"duplicate language code: {code}")
            continue
        if not isinstance(label, str) or not label.strip():
            _err(errors, model_id, f"language {code} needs a label")
            continue
        token_id = item.get("token_id")
        if token_id is not None and (not isinstance(token_id, int) or token_id < 0):
            _err(errors, model_id, f"language {code}: token_id must be an int")
            continue
        seen.add(code)
        out.append(Language(code=code, label=label, token_id=token_id))
    return tuple(out)


def _validate_entry(raw: Any, seen_ids: set[str], errors: list[str]) -> ModelSpec | None:
    if not isinstance(raw, dict):
        _err(errors, None, "entry must be an object")
        return None

    model_id = raw.get("id")
    if not isinstance(model_id, str) or not ID_RE.match(model_id):
        _err(errors, None, f"bad id: {model_id!r}")
        return None
    if model_id in seen_ids:
        _err(errors, model_id, "duplicate id")
        return None
    seen_ids.add(model_id)

    task = raw.get("task")
    if task not in TASKS:
        _err(errors, model_id, f"task must be one of {sorted(TASKS)}")
        return None

    engine = raw.get("engine")
    if engine not in ENGINES:
        _err(errors, model_id, f"engine must be one of {sorted(ENGINES)}")
        return None
    if ENGINES[engine] != task:
        _err(errors, model_id, f"engine {engine!r} cannot serve task {task!r}")
        return None

    repo = raw.get("repo")
    if not isinstance(repo, str) or not REPO_RE.match(repo):
        _err(errors, model_id, f"repo must look like owner/name, got {repo!r}")
        return None

    revision = raw.get("revision")
    if not isinstance(revision, str) or not REV_RE.match(revision):
        _err(errors, model_id, "revision must be a pinned commit sha (7-40 hex chars)")
        return None

    size_mb = raw.get("size_mb")
    if not isinstance(size_mb, int) or size_mb <= 0:
        _err(errors, model_id, "size_mb must be a positive int")
        return None

    device = raw.get("device")
    if device not in DEVICES:
        _err(errors, model_id, f"device must be one of {sorted(DEVICES)}")
        return None

    license_name = raw.get("license")
    if not isinstance(license_name, str) or not license_name.strip():
        _err(errors, model_id, "license is required")
        return None

    gated = raw.get("gated")
    if not isinstance(gated, bool):
        _err(errors, model_id, "gated must be true or false")
        return None

    patterns = raw.get("allow_patterns")
    if not isinstance(patterns, list) or not patterns or not all(isinstance(p, str) and p.strip() for p in patterns):
        _err(errors, model_id, "allow_patterns must be a non-empty list of glob patterns")
        return None

    languages = _validate_languages(raw.get("languages"), model_id, errors)
    if not languages:
        return None

    name = raw.get("name")
    if not isinstance(name, str) or not name.strip():
        _err(errors, model_id, "name is required")
        return None

    notes = raw.get("notes", "")
    if not isinstance(notes, str):
        _err(errors, model_id, "notes must be a string")
        return None

    metrics = raw.get("metrics", {})
    if not isinstance(metrics, dict):
        _err(errors, model_id, "metrics must be an object")
        return None

    source = raw.get("source", f"https://huggingface.co/{repo}")
    if not isinstance(source, str) or not source.startswith("https://huggingface.co/"):
        _err(errors, model_id, "source must be a huggingface.co URL")
        return None

    return ModelSpec(
        id=model_id,
        name=name,
        task=task,
        engine=engine,
        repo=repo,
        revision=revision,
        languages=languages,
        size_mb=size_mb,
        device=device,
        license=license_name,
        gated=gated,
        allow_patterns=tuple(patterns),
        notes=notes.strip(),
        metrics=metrics,
        source=source,
    )


def load_registry(path: str | Path) -> Registry:
    path = Path(path)
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        raise RegistryError(f"models.json not found at {path}") from None
    except json.JSONDecodeError as exc:
        raise RegistryError(f"models.json is not valid JSON: {exc}") from None

    if not isinstance(raw, dict) or not isinstance(raw.get("models"), list):
        raise RegistryError("models.json must be an object with a 'models' list")

    errors: list[str] = []
    seen_ids: set[str] = set()
    models: list[ModelSpec] = []
    for entry in raw["models"]:
        before = len(errors)
        spec = _validate_entry(entry, seen_ids, errors)
        if spec is not None and len(errors) == before:
            models.append(spec)

    if errors:
        raise RegistryError("invalid models.json:\n  - " + "\n  - ".join(errors))

    return Registry(models)
