"""Phase 2 gate: the HTTP path must produce the same text as the engine.

    uv run python scripts/check_transcribe.py

Uses a public LibriSpeech sample (English) so the result is checkable, then
runs the exact same clip through POST /api/transcribe.
"""

from __future__ import annotations

import sys
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app import audio as audio_mod  # noqa: E402
from app.config import REGISTRY_PATH, models_dir  # noqa: E402
from app.downloads import DownloadManager  # noqa: E402
from app.engines.whisper_hf import WhisperHFEngine  # noqa: E402
from app.registry import load_registry  # noqa: E402

MODEL_ID = "whisper-tiny"
CLIP_URL = "https://cdn-media.huggingface.co/speech_samples/sample1.flac"
CLIP_PATH = Path(__file__).resolve().parents[1] / "eval_audio" / "sample1.flac"


def ensure_clip() -> Path:
    if CLIP_PATH.is_file() and CLIP_PATH.stat().st_size > 1000:
        return CLIP_PATH
    CLIP_PATH.parent.mkdir(parents=True, exist_ok=True)
    print(f"fetching test clip from {CLIP_URL}")
    with urllib.request.urlopen(CLIP_URL, timeout=60) as response:
        CLIP_PATH.write_bytes(response.read())
    return CLIP_PATH


def normalise(text: str) -> str:
    return " ".join(text.lower().split())


def main() -> int:
    registry = load_registry(REGISTRY_PATH)
    root = models_dir()
    spec = registry.get(MODEL_ID)

    if not spec.is_installed(root):
        print(f"{MODEL_ID} missing, downloading ...")
        manager = DownloadManager(registry, root)
        manager.start(MODEL_ID)
        if manager.wait(MODEL_ID, timeout=900)["state"] != "ready":
            print("download failed")
            return 1

    clip = ensure_clip()
    work = audio_mod.decode(clip, audio_mod.WORK_SR)
    audio_16k = audio_mod.resample(work, audio_mod.WORK_SR, audio_mod.TARGET_SR)
    print(f"clip: {clip.name}, {audio_mod.duration(audio_16k):.2f}s at 16 kHz")

    engine = WhisperHFEngine(spec)
    engine.load(str(spec.local_dir(root)), "cpu")
    direct = engine.transcribe(audio_16k, "eng")
    engine.unload()
    print(f"direct engine : {direct!r}")

    from fastapi.testclient import TestClient

    from app.main import create_app

    with TestClient(create_app(registry=registry, models_dir=root)) as client:
        response = client.post(
            "/api/transcribe",
            files={"audio": (clip.name, clip.read_bytes(), "audio/flac")},
            data={"model_id": MODEL_ID, "lang": "eng"},
        )

    if response.status_code != 200:
        print(f"HTTP {response.status_code}: {response.text[:500]}")
        print("PHASE 2 CHECK: FAILED")
        return 1

    body = response.json()
    api_text = body["raw"]["text"]
    print(f"POST /api/transcribe: {api_text!r}")
    print(f"timings (s)   : {body['raw']['timings']}")
    print(f"rtf           : {body['raw']['rtf']}")

    if normalise(direct) != normalise(api_text):
        print("MISMATCH between engine and API text")
        print("PHASE 2 CHECK: FAILED")
        return 1

    print("PHASE 2 CHECK: PASSED (engine and API agree)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
