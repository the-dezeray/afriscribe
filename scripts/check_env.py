"""Phase 0 environment check.

Run with:  uv run python scripts/check_env.py --require-denoise

Exits non-zero if any required check fails.
"""

from __future__ import annotations

import argparse
import importlib
import os
import platform
import re
import shutil
import subprocess
import sys
import tempfile
from dataclasses import dataclass, field

MIN_FFMPEG_MAJOR = 4


@dataclass
class Report:
    lines: list[str] = field(default_factory=list)
    failures: list[str] = field(default_factory=list)

    def ok(self, label: str, detail: str = "") -> None:
        self.lines.append(f"PASS  {label}" + (f"  [{detail}]" if detail else ""))

    def warn(self, label: str, detail: str = "") -> None:
        self.lines.append(f"WARN  {label}" + (f"  [{detail}]" if detail else ""))

    def fail(self, label: str, detail: str = "") -> None:
        self.lines.append(f"FAIL  {label}" + (f"  [{detail}]" if detail else ""))
        self.failures.append(label)

    def render(self) -> str:
        return "\n".join(self.lines)


def version_tuple(version: str) -> tuple[int, ...]:
    parts = re.findall(r"\d+", version)
    return tuple(int(p) for p in parts[:3]) or (0,)


def check_python(rep: Report) -> None:
    major, minor = sys.version_info[:2]
    if (major, minor) == (3, 11):
        rep.ok("python==3.11", f"{platform.python_version()} {platform.machine()}")
    else:
        rep.fail("python==3.11", f"found {platform.python_version()}")


def check_packages(rep: Report) -> None:
    import importlib.metadata as md

    required = [
        ("torch", "torch"),
        ("torchaudio", "torchaudio"),
        ("transformers", "transformers"),
        ("huggingface-hub", "huggingface_hub"),
        ("tokenizers", "tokenizers"),
        ("numpy", "numpy"),
        ("fastapi", "fastapi"),
        ("uvicorn", "uvicorn"),
        ("python-multipart", "multipart"),
        ("sentencepiece", "sentencepiece"),
    ]
    for dist, mod_name in required:
        try:
            importlib.import_module(mod_name)
            version = md.version(dist)
            rep.ok(f"import {dist}", version)
        except Exception as exc:  # noqa: BLE001 - report, do not crash the check
            rep.fail(f"import {dist}", f"{type(exc).__name__}: {exc}")
            continue

        if dist == "torch" and version_tuple(version) >= (2, 9):
            rep.fail("torch<2.9", version)
        if dist == "torchaudio" and version_tuple(version) >= (2, 9):
            rep.fail("torchaudio<2.9", version)
        if dist == "transformers" and version_tuple(version)[0] != 4:
            rep.fail("transformers 4.x", version)
        if dist == "numpy" and version_tuple(version) >= (2,):
            rep.fail("numpy<2 (DeepFilterNet)", version)

    try:
        import torch
        import torchaudio

        if torchaudio.__version__.split("+")[0] != torch.__version__.split("+")[0]:
            rep.fail("torch/torchaudio version match", f"{torch.__version__} vs {torchaudio.__version__}")
        else:
            rep.ok("torch/torchaudio version match", torch.__version__)
    except Exception as exc:  # noqa: BLE001
        rep.fail("torch/torchaudio version match", str(exc))


def check_ffmpeg(rep: Report) -> None:
    exe = shutil.which("ffmpeg")
    if not exe:
        rep.fail("ffmpeg on PATH")
        return
    try:
        out = subprocess.run(
            [exe, "-hide_banner", "-version"],
            capture_output=True,
            text=True,
            timeout=30,
            check=True,
        ).stdout
    except Exception as exc:  # noqa: BLE001
        rep.fail("ffmpeg runs", str(exc))
        return

    match = re.search(r"ffmpeg version (\S+)", out)
    version = match.group(1) if match else "unknown"
    major_match = re.match(r"(\d+)", version)
    major = int(major_match.group(1)) if major_match else 0
    if major >= MIN_FFMPEG_MAJOR:
        rep.ok("ffmpeg on PATH", f"{exe} {version}")
    else:
        rep.fail("ffmpeg version", f"{version} < {MIN_FFMPEG_MAJOR}")

    # Smoke test the decode path the app will use: arbitrary input -> 16 kHz mono f32le.
    with tempfile.TemporaryDirectory() as tmp:
        src = os.path.join(tmp, "tone.wav")
        try:
            subprocess.run(
                [exe, "-hide_banner", "-loglevel", "error", "-y",
                 "-f", "lavfi", "-i", "sine=frequency=440:duration=0.5:sample_rate=48000",
                 "-ac", "1", "-c:a", "pcm_s16le", src],
                check=True, capture_output=True, timeout=30,
            )
            raw = subprocess.run(
                [exe, "-hide_banner", "-loglevel", "error", "-i", src,
                 "-ac", "1", "-ar", "16000", "-f", "f32le", "-"],
                check=True, capture_output=True, timeout=30,
            ).stdout
            n = len(raw) // 4
            if abs(n - 8000) <= 80:  # 0.5 s at 16 kHz, allow container padding
                rep.ok("ffmpeg 48k->16k mono f32 decode", f"{n} samples")
            else:
                rep.fail("ffmpeg 48k->16k mono f32 decode", f"{n} samples, expected ~8000")
        except Exception as exc:  # noqa: BLE001
            rep.fail("ffmpeg 48k->16k mono f32 decode", str(exc))


def check_denoise(rep: Report, required: bool) -> None:
    try:
        from df.enhance import enhance, init_df, load_audio, save_audio  # noqa: F401

        rep.ok("import DeepFilterNet (df.enhance)", "lazy import path available")
    except Exception as exc:  # noqa: BLE001
        label = "import DeepFilterNet (optional)"
        if required:
            rep.fail(label, f"{type(exc).__name__}: {exc}")
        else:
            rep.warn(label, f"{type(exc).__name__}: {exc}")


def check_device(rep: Report) -> None:
    try:
        import torch

        if torch.cuda.is_available():
            rep.ok("device", f"cuda:{torch.cuda.get_device_name(0)}")
        elif getattr(torch.backends, "mps", None) and torch.backends.mps.is_available():
            rep.ok("device", "mps")
        else:
            rep.warn("device", f"cpu only, {torch.get_num_threads()} threads (no CUDA found)")
    except Exception as exc:  # noqa: BLE001
        rep.fail("device", str(exc))

    token = bool(os.environ.get("HF_TOKEN") or os.environ.get("HUGGING_FACE_HUB_TOKEN"))
    rep.lines.append(
        "INFO  HF token in environment: "
        + ("set (never written to disk or committed)" if token else "not set")
    )


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--require-denoise",
        action="store_true",
        help="treat a missing DeepFilterNet install as a failure",
    )
    args = parser.parse_args()

    rep = Report()
    check_python(rep)
    check_packages(rep)
    check_ffmpeg(rep)
    check_denoise(rep, args.require_denoise)
    check_device(rep)

    print(rep.render())
    print()
    if rep.failures:
        print(f"PHASE 0 CHECK: FAILED ({len(rep.failures)} issue(s))")
        return 1
    print("PHASE 0 CHECK: PASSED")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
