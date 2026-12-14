"""Phase 1 gate.

Downloads whisper-tiny through the app's DownloadManager, then loads it in a
fresh process with HF_HUB_OFFLINE=1 and an empty HF cache, proving the model
runs from local files alone.

    uv run python scripts/check_offline_load.py
"""

from __future__ import annotations

import os
import subprocess
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.config import REGISTRY_PATH, models_dir  # noqa: E402
from app.downloads import DownloadManager  # noqa: E402
from app.registry import load_registry  # noqa: E402

MODEL_ID = "whisper-tiny"

LOAD_SNIPPET = r"""
import os, sys
import numpy as np
import torch
from transformers import AutoModelForSpeechSeq2Seq, AutoProcessor

model_dir = os.environ["MODEL_DIR"]
assert os.environ.get("HF_HUB_OFFLINE") == "1", "offline flag missing"

processor = AutoProcessor.from_pretrained(model_dir, local_files_only=True)
model = AutoModelForSpeechSeq2Seq.from_pretrained(model_dir, local_files_only=True).eval()

audio = np.zeros(16000, dtype=np.float32)
features = processor(audio, sampling_rate=16000, return_tensors="pt").input_features
with torch.no_grad():
    ids = model.generate(features, max_new_tokens=4)

params = sum(p.numel() for p in model.parameters()) / 1e6
text = processor.tokenizer.decode(ids[0], skip_special_tokens=True)
print(f"loaded {params:.0f}M params from {model_dir}")
print(f"generated {text!r}")
"""


def main() -> int:
    registry = load_registry(REGISTRY_PATH)
    spec = registry.get(MODEL_ID)
    root = models_dir()
    manager = DownloadManager(registry, root)

    if not spec.is_installed(root):
        print(f"downloading {spec.repo} @ {spec.revision[:12]} ...")
        manager.start(MODEL_ID)
        status = manager.wait(MODEL_ID, timeout=900)
        if status["state"] != "ready":
            print("DOWNLOAD FAILED:", status["error"])
            return 1
        print(f"downloaded {status['downloaded_bytes'] / 1e6:.1f} MB")
    else:
        print(f"{MODEL_ID} already installed at {spec.local_dir(root)}")

    with tempfile.TemporaryDirectory() as tmp:
        env = {
            **os.environ,
            "MODEL_DIR": str(spec.local_dir(root)),
            "HF_HUB_OFFLINE": "1",
            "TRANSFORMERS_OFFLINE": "1",
            "HF_HUB_DISABLE_TELEMETRY": "1",
            "HF_HOME": tmp,
            "HF_HUB_CACHE": str(Path(tmp) / "hub"),
        }
        env.pop("HF_TOKEN", None)
        result = subprocess.run(
            [sys.executable, "-c", LOAD_SNIPPET],
            env=env,
            capture_output=True,
            text=True,
            timeout=600,
        )

    if result.returncode != 0:
        print(result.stdout[-2000:])
        print(result.stderr[-4000:])
        print("PHASE 1 CHECK: FAILED (offline load)")
        return 1

    print(result.stdout.strip())
    print("PHASE 1 CHECK: PASSED (model loads with HF_HUB_OFFLINE=1)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
