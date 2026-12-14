"""Model downloads: snapshot_download in a worker thread, with progress.

Progress is measured by summing the bytes under the model directory, so it
works regardless of how huggingface_hub reports tqdm. Network touches happen
only here: never during inference.
"""

from __future__ import annotations

import fnmatch
import json
import logging
import os
import shutil
import threading
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Callable

from .config import models_dir as default_models_dir
from .registry import INSTALL_MARKER, ModelSpec, Registry

log = logging.getLogger(__name__)

GATED_HELP = (
    "This model is gated. Accept its terms on Hugging Face, then export HF_TOKEN "
    "and restart the app before downloading."
)
OFFLINE_HELP = "Downloads are disabled while HF_HUB_OFFLINE is set. Unset it and retry."


class DownloadError(RuntimeError):
    pass


class ModelBusy(DownloadError):
    pass


@dataclass
class Job:
    state: str = "idle"  # idle | downloading | ready | error
    downloaded_bytes: int = 0
    total_bytes: int = 0
    error: str | None = None
    started_at: float | None = None
    finished_at: float | None = None
    extra: dict[str, Any] = field(default_factory=dict)

    def public(self, spec: ModelSpec, installed: bool) -> dict[str, Any]:
        total = self.total_bytes
        done = self.downloaded_bytes
        if self.state == "ready":
            percent = 100.0
        elif total > 0:
            percent = round(min(100.0, 100.0 * done / total), 1)
        else:
            percent = 0.0
        return {
            "id": spec.id,
            "state": self.state,
            "downloaded_bytes": done,
            "total_bytes": total,
            "percent": percent,
            "error": self.error,
            "gated": spec.gated,
            "installed": installed,
        }


def _dir_bytes(path: Path) -> int:
    if not path.exists():
        return 0
    total = 0
    for item in path.rglob("*"):
        try:
            if item.is_file():
                total += item.stat().st_size
        except OSError:
            continue
    return total


def _default_snapshot() -> Callable[..., str]:
    from huggingface_hub import snapshot_download

    return snapshot_download


class DownloadManager:
    def __init__(
        self,
        registry: Registry,
        root: Path | None = None,
        snapshot: Callable[..., str] | None = None,
        poll_seconds: float = 0.4,
    ):
        self.registry = registry
        self.root = Path(root) if root else default_models_dir()
        self._snapshot = snapshot
        self._poll = poll_seconds
        self._jobs: dict[str, Job] = {}
        self._threads: dict[str, threading.Thread] = {}
        self._lock = threading.Lock()

    # -- public API ---------------------------------------------------------

    def status(self, model_id: str) -> dict[str, Any]:
        spec = self.registry.get(model_id)
        with self._lock:
            job = self._jobs.get(model_id)
            if job is None:
                job = Job(state="ready" if spec.is_installed(self.root) else "idle")
                if job.state == "ready":
                    job.downloaded_bytes = job.total_bytes = _dir_bytes(spec.local_dir(self.root))
                self._jobs[model_id] = job
            return job.public(spec, spec.is_installed(self.root))

    def start(self, model_id: str, token: str | None = None) -> dict[str, Any]:
        spec = self.registry.get(model_id)
        if spec.is_installed(self.root):
            return self.status(model_id)

        token = token or os.environ.get("HF_TOKEN") or os.environ.get("HUGGING_FACE_HUB_TOKEN")
        if spec.gated and not token:
            return self._fail(spec, GATED_HELP)
        if os.environ.get("HF_HUB_OFFLINE"):
            return self._fail(spec, OFFLINE_HELP)

        with self._lock:
            job = self._jobs.get(model_id)
            if job and job.state == "downloading":
                return job.public(spec, False)
            job = Job(state="downloading", started_at=time.time())
            self._jobs[model_id] = job

        worker = threading.Thread(
            target=self._run, args=(spec, token), name=f"download-{model_id}", daemon=True
        )
        self._threads[model_id] = worker
        worker.start()
        return self.status(model_id)

    def delete(self, model_id: str) -> bool:
        spec = self.registry.get(model_id)
        with self._lock:
            job = self._jobs.get(model_id)
            if job and job.state == "downloading":
                raise ModelBusy(f"{model_id} is downloading; wait for it to finish")
            target = spec.local_dir(self.root)
            removed = False
            if target.exists():
                shutil.rmtree(target)
                removed = True
            self._jobs.pop(model_id, None)
        return removed

    def wait(self, model_id: str, timeout: float | None = None) -> dict[str, Any]:
        deadline = None if timeout is None else time.time() + timeout
        while True:
            status = self.status(model_id)
            if status["state"] in ("ready", "error", "idle"):
                return status
            if deadline and time.time() > deadline:
                raise TimeoutError(f"download of {model_id} did not finish in {timeout}s")
            time.sleep(0.25)

    # -- internals ----------------------------------------------------------

    def _fail(self, spec: ModelSpec, message: str) -> dict[str, Any]:
        with self._lock:
            job = Job(state="error", error=message, started_at=time.time(), finished_at=time.time())
            self._jobs[spec.id] = job
        return job.public(spec, spec.is_installed(self.root))

    def _get_snapshot(self) -> Callable[..., str]:
        return self._snapshot or _default_snapshot()

    def _expected_bytes(self, spec: ModelSpec, token: str | None) -> int:
        from huggingface_hub import HfApi

        try:
            info = HfApi().model_info(
                spec.repo, revision=spec.revision, files_metadata=True, token=token
            )
        except Exception as exc:  # noqa: BLE001 - fall back to the registry estimate
            log.warning("could not size %s from the Hub: %s", spec.repo, exc)
            return spec.size_mb * 1_000_000

        total = 0
        for sibling in info.siblings or []:
            name = sibling.rfilename
            if any(fnmatch.fnmatch(name, pattern) for pattern in spec.allow_patterns):
                total += sibling.size or 0
        return total or spec.size_mb * 1_000_000

    def _run(self, spec: ModelSpec, token: str | None) -> None:
        target = spec.local_dir(self.root)
        try:
            target.mkdir(parents=True, exist_ok=True)
            expected = self._expected_bytes(spec, token)
            with self._lock:
                self._jobs[spec.id].total_bytes = expected

            stop = threading.Event()
            monitor = threading.Thread(
                target=self._monitor, args=(spec.id, target, stop), daemon=True
            )
            monitor.start()
            try:
                snapshot = self._get_snapshot()
                snapshot(
                    repo_id=spec.repo,
                    revision=spec.revision,
                    local_dir=str(target),
                    allow_patterns=list(spec.allow_patterns),
                    token=token,
                )
            finally:
                stop.set()
                monitor.join(timeout=2.0)

            shutil.rmtree(target / ".cache", ignore_errors=True)
            size = _dir_bytes(target)
            marker = {
                "repo": spec.repo,
                "revision": spec.revision,
                "license": spec.license,
                "bytes": size,
                "downloaded_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            }
            (target / INSTALL_MARKER).write_text(json.dumps(marker, indent=2), encoding="utf-8")

            with self._lock:
                job = self._jobs[spec.id]
                job.state = "ready"
                job.downloaded_bytes = job.total_bytes = size
                job.finished_at = time.time()
                job.error = None
            log.info("downloaded %s (%d MB)", spec.id, size // 1_000_000)
        except Exception as exc:  # noqa: BLE001 - surfaced to the UI as an error state
            message = self._friendly_error(exc)
            log.error("download of %s failed: %s", spec.id, message)
            with self._lock:
                job = self._jobs[spec.id]
                job.state = "error"
                job.error = message
                job.finished_at = time.time()

    def _monitor(self, model_id: str, target: Path, stop: threading.Event) -> None:
        while not stop.is_set():
            size = _dir_bytes(target)
            with self._lock:
                job = self._jobs.get(model_id)
                if job is None:
                    return
                job.downloaded_bytes = size
            stop.wait(self._poll)

    @staticmethod
    def _friendly_error(exc: Exception) -> str:
        text = f"{type(exc).__name__}: {exc}"
        lowered = text.lower()
        if "gated" in lowered or "401" in lowered or "403" in lowered:
            return GATED_HELP
        if "offline" in lowered:
            return OFFLINE_HELP
        if "connection" in lowered or "timeout" in lowered or "resolve" in lowered:
            return "Could not reach huggingface.co. Check the connection, then retry."
        return text
