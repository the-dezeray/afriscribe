"""Phase 3 gate: Setswana -> English with the network switched off.

    uv run python scripts/check_translate.py

HF_HUB_OFFLINE is set before transformers is imported, HF_HOME points at an
empty temp dir, and the model is loaded from ./models with local_files_only.
The same loaded translator then serves the HTTP request, so there is exactly
one copy in memory and the two results are directly comparable.
"""

from __future__ import annotations

import os
import sys
import tempfile
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

# Offline mode must be in place before any transformers/hub import.
os.environ["HF_HUB_OFFLINE"] = "1"
os.environ["TRANSFORMERS_OFFLINE"] = "1"
os.environ["HF_HUB_DISABLE_TELEMETRY"] = "1"
os.environ.setdefault("HF_HOME", tempfile.mkdtemp(prefix="native-whisper-offline-"))
os.environ.pop("HF_TOKEN", None)
os.environ.pop("HUGGING_FACE_HUB_TOKEN", None)

from app.config import REGISTRY_PATH, models_dir  # noqa: E402
from app.downloads import DownloadManager  # noqa: E402
from app.engines.hub import EngineHub  # noqa: E402
from app.engines.nllb_ct2 import NLLBCT2Translator  # noqa: E402
from app.registry import load_registry  # noqa: E402

MODEL_ID = "nllb-600m"
TEXT = "Dumela, o kae?"


def main() -> int:
    registry = load_registry(REGISTRY_PATH)
    spec = registry.get(MODEL_ID)
    root = models_dir()

    if not spec.is_installed(root):
        # Downloading needs the network, so leave offline mode for the fetch.
        os.environ.pop("HF_HUB_OFFLINE")
        os.environ.pop("TRANSFORMERS_OFFLINE")
        print(f"downloading {spec.repo} ({spec.size_mb} MB) ...")
        manager = DownloadManager(registry, root)
        manager.start(MODEL_ID)
        status = manager.wait(MODEL_ID, timeout=5400)
        if status["state"] != "ready":
            print("DOWNLOAD FAILED:", status["error"])
            return 1
        os.environ["HF_HUB_OFFLINE"] = "1"
        os.environ["TRANSFORMERS_OFFLINE"] = "1"

    translator = NLLBCT2Translator(spec)
    started = time.perf_counter()
    translator.load(str(spec.local_dir(root)), "cpu")
    load_seconds = time.perf_counter() - started

    started = time.perf_counter()
    offline_text = translator.translate(TEXT, "tsn", "eng")
    translate_seconds = time.perf_counter() - started
    print(f"offline load      : {load_seconds:.2f}s")
    print(f"offline tsn->eng  : {offline_text!r} ({translate_seconds:.2f}s)")

    from fastapi.testclient import TestClient

    from app.main import create_app

    class OneModelHub(EngineHub):
        def translator(self, spec, models_dir):  # noqa: ANN001
            return translator, 0.0

    hub = OneModelHub(translator_factory=lambda _spec: translator)
    app = create_app(registry=registry, models_dir=root, hub=hub, warmup=False)

    with TestClient(app) as client:
        response = client.post(
            "/api/translate",
            json={"text": TEXT, "src": "tsn", "tgt": "eng", "model_id": MODEL_ID},
        )

    if response.status_code != 200:
        print(f"HTTP {response.status_code}: {response.text[:500]}")
        print("PHASE 3 CHECK: FAILED")
        return 1

    body = response.json()
    print(f"POST /api/translate: {body['translation']!r} timings={body['timings']}")

    if " ".join(offline_text.lower().split()) != " ".join(body["translation"].lower().split()):
        print("MISMATCH between offline call and API")
        print("PHASE 3 CHECK: FAILED")
        return 1
    if not body["translation"].strip():
        print("empty translation")
        print("PHASE 3 CHECK: FAILED")
        return 1

    print("PHASE 3 CHECK: PASSED (tsn->eng works with HF_HUB_OFFLINE=1)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
