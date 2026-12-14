from __future__ import annotations

import threading
import time
from pathlib import Path

import pytest

from app.config import REGISTRY_PATH
from app.downloads import DownloadManager, ModelBusy
from app.registry import INSTALL_MARKER, load_registry


class FakeManager(DownloadManager):
    """Never touches the network; reports a fixed expected size."""

    def __init__(self, *args, block: threading.Event | None = None, **kwargs):
        super().__init__(*args, **kwargs)
        self.block = block

    def _expected_bytes(self, spec, token):  # noqa: ANN001
        return 4096

    def _get_snapshot(self):  # type: ignore[override]
        def fake(**kwargs):
            if self.block is not None:
                self.block.wait(timeout=5)
            target = Path(kwargs["local_dir"])
            target.mkdir(parents=True, exist_ok=True)
            (target / "config.json").write_text("{}", encoding="utf-8")
            (target / "model.safetensors").write_bytes(b"\0" * 2048)
            return str(target)

        return fake


@pytest.fixture()
def registry():
    return load_registry(REGISTRY_PATH)


def test_download_lifecycle(tmp_path, registry):
    mgr = FakeManager(registry, tmp_path, poll_seconds=0.05)

    idle = mgr.status("whisper-tiny")
    assert idle["state"] == "idle"
    assert idle["percent"] == 0

    started = mgr.start("whisper-tiny")
    assert started["state"] in ("downloading", "ready")

    done = mgr.wait("whisper-tiny", timeout=10)
    assert done["state"] == "ready", done
    assert done["percent"] == 100
    assert done["downloaded_bytes"] > 0

    target = tmp_path / "whisper-tiny"
    assert (target / INSTALL_MARKER).is_file()
    assert (target / "config.json").is_file()
    assert not (target / ".cache").exists()

    assert mgr.delete("whisper-tiny") is True
    assert not target.exists()
    assert mgr.status("whisper-tiny")["state"] == "idle"

    # Deleting something that was never there is a no-op, not an error.
    assert mgr.delete("whisper-tiny") is False


def test_gated_model_without_token_fails_with_help(tmp_path, registry, monkeypatch):
    monkeypatch.delenv("HF_TOKEN", raising=False)
    monkeypatch.delenv("HUGGING_FACE_HUB_TOKEN", raising=False)
    mgr = FakeManager(registry, tmp_path, poll_seconds=0.05)

    status = mgr.start("sunflower-asr")
    assert status["state"] == "error"
    assert "gated" in (status["error"] or "").lower()
    assert status["gated"] is True


def test_offline_mode_refuses_downloads(tmp_path, registry, monkeypatch):
    monkeypatch.setenv("HF_HUB_OFFLINE", "1")
    mgr = FakeManager(registry, tmp_path, poll_seconds=0.05)
    status = mgr.start("whisper-tiny")
    assert status["state"] == "error"
    assert "offline" in (status["error"] or "").lower()


def test_delete_refuses_while_downloading(tmp_path, registry):
    release = threading.Event()
    mgr = FakeManager(registry, tmp_path, block=release, poll_seconds=0.05)
    mgr.start("whisper-small")
    try:
        with pytest.raises(ModelBusy):
            mgr.delete("whisper-small")
    finally:
        release.set()
        mgr.wait("whisper-small", timeout=10)


def test_unknown_model_raises(tmp_path, registry):
    mgr = FakeManager(registry, tmp_path)
    with pytest.raises(KeyError):
        mgr.status("does-not-exist")
    with pytest.raises(KeyError):
        mgr.start("does-not-exist")
