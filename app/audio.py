"""Audio decoding and chunking.

Everything goes through ffmpeg, so any container the browser or a phone can
produce (webm/opus, m4a, wav, ogg) is accepted. No network at inference time.
"""

from __future__ import annotations

import shutil
import subprocess
from dataclasses import dataclass
from pathlib import Path

import numpy as np

TARGET_SR = 16_000
WORK_SR = 48_000


class AudioError(RuntimeError):
    pass


def ffmpeg_path() -> str:
    exe = shutil.which("ffmpeg")
    if not exe:
        raise AudioError("ffmpeg was not found on PATH")
    return exe


def decode(path: str | Path, sample_rate: int = WORK_SR) -> np.ndarray:
    """Decode any file ffmpeg understands to mono float32 at sample_rate."""
    cmd = [
        ffmpeg_path(),
        "-hide_banner",
        "-loglevel", "error",
        "-nostdin",
        "-i", str(path),
        "-vn",
        "-ac", "1",
        "-ar", str(sample_rate),
        "-f", "f32le",
        "-acodec", "pcm_f32le",
        "pipe:1",
    ]
    proc = subprocess.run(cmd, capture_output=True)
    if proc.returncode != 0:
        detail = proc.stderr.decode("utf-8", "replace").strip().splitlines()
        raise AudioError(detail[-1] if detail else "ffmpeg could not decode this file")
    audio = np.frombuffer(proc.stdout, dtype="<f4").astype(np.float32, copy=True)
    if audio.size == 0:
        raise AudioError("the file contained no audio")
    peak = float(np.max(np.abs(audio)))
    if peak > 1.0:
        audio = audio / peak
    return audio


def resample(audio: np.ndarray, orig_sr: int, target_sr: int = TARGET_SR) -> np.ndarray:
    if orig_sr == target_sr:
        return audio
    try:
        import torch
        import torchaudio.functional as F

        tensor = torch.from_numpy(np.ascontiguousarray(audio))
        out = F.resample(tensor, orig_sr, target_sr)
        return out.numpy().astype(np.float32, copy=False)
    except Exception as exc:  # noqa: BLE001 - fall back to ffmpeg-free linear resample
        if orig_sr % target_sr != 0:
            raise AudioError(f"could not resample {orig_sr} Hz to {target_sr} Hz: {exc}") from exc
        step = orig_sr // target_sr
        kept = audio[::step]
        window = audio[: len(kept) * step].reshape(len(kept), step).mean(axis=1)
        return window.astype(np.float32, copy=False)


def duration(audio: np.ndarray, sample_rate: int = TARGET_SR) -> float:
    return len(audio) / float(sample_rate)


@dataclass(frozen=True)
class Clip:
    audio: np.ndarray
    sample_rate: int

    @property
    def seconds(self) -> float:
        return duration(self.audio, self.sample_rate)


def split(audio: np.ndarray, sample_rate: int = TARGET_SR, max_seconds: float = 30.0,
          search_seconds: float = 3.0) -> list[np.ndarray]:
    """Split into chunks of at most max_seconds, cutting at the quietest point
    in the last few seconds so words are less likely to be sliced in half."""
    limit = int(max_seconds * sample_rate)
    if len(audio) <= limit:
        return [audio]

    chunks: list[np.ndarray] = []
    start = 0
    total = len(audio)
    frame_len = max(1, int(0.02 * sample_rate))
    window = min(int(search_seconds * sample_rate), limit // 2)

    while total - start > limit:
        hard_end = start + limit
        segment = audio[hard_end - window:hard_end]
        frames = len(segment) // frame_len
        cut = hard_end
        if frames:
            block = segment[: frames * frame_len].reshape(frames, frame_len)
            energy = np.sqrt(np.mean(block.astype(np.float64) ** 2, axis=1) + 1e-12)
            cut = hard_end - window + int(np.argmin(energy)) * frame_len + frame_len // 2
        if cut - start < sample_rate:  # never emit a sub-second chunk
            cut = hard_end
        chunks.append(audio[start:cut])
        start = cut

    if start < total:
        chunks.append(audio[start:])
    return [c for c in chunks if len(c)]


def write_wav(path: str | Path, audio: np.ndarray, sample_rate: int) -> None:
    """Minimal PCM16 writer, used by tests and the denoise comparison."""
    import wave

    pcm = np.clip(audio, -1.0, 1.0)
    pcm16 = (pcm * 32767.0).astype("<i2")
    with wave.open(str(path), "wb") as handle:
        handle.setnchannels(1)
        handle.setsampwidth(2)
        handle.setframerate(sample_rate)
        handle.writeframes(pcm16.tobytes())
