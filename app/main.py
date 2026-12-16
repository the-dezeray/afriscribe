"""FastAPI app: model management, transcription, and the exported web UI.

Network is used only by the download endpoints. Transcription and translation
read from ./models and never call out.
"""

from __future__ import annotations

import logging
import re
import tempfile
import threading
import time
from contextlib import asynccontextmanager, suppress
from pathlib import Path
from typing import Any

import numpy as np
from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool

from . import __version__
from . import audio as audio_mod
from .config import FRONTEND_OUT_DIR, REGISTRY_PATH, models_dir as default_models_dir
from .downloads import DownloadManager, ModelBusy
from .engines.hub import EngineHub
from .registry import ModelSpec, Registry, load_registry

log = logging.getLogger("native-whisper")

MAX_UPLOAD_BYTES = 40 * 1024 * 1024
SUFFIX_RE = re.compile(r"^\.[A-Za-z0-9]{1,8}$")
CONTENT_SUFFIX = {
    "audio/webm": ".webm",
    "audio/ogg": ".ogg",
    "audio/mp4": ".m4a",
    "audio/mpeg": ".mp3",
    "audio/wav": ".wav",
    "audio/x-wav": ".wav",
    "audio/flac": ".flac",
}

PLACEHOLDER_HTML = """<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Native Whisper</title></head>
<body style="font-family:system-ui;padding:2rem">
<h1>Native Whisper</h1>
<p>The web UI has not been built yet. Run <code>pnpm build</code> inside
<code>frontend/</code> to generate <code>frontend/out</code>.
The API is running at <a href="/docs">/docs</a>.</p>
</body></html>"""


class TranslateRequest(BaseModel):
    text: str = Field(min_length=1, max_length=5000)
    src: str
    tgt: str
    model_id: str


def _spec_or_404(registry: Registry, model_id: str) -> ModelSpec:
    try:
        return registry.get(model_id)
    except KeyError:
        raise HTTPException(status_code=404, detail=f"unknown model: {model_id}") from None


def _check_installed(spec: ModelSpec, root: Path) -> None:
    if not spec.is_installed(root):
        raise HTTPException(
            status_code=409,
            detail=f"{spec.id} is not downloaded yet. Download it first.",
        )


def _suffix_for(upload: UploadFile) -> str:
    name = upload.filename or ""
    suffix = Path(name).suffix
    if SUFFIX_RE.match(suffix or ""):
        return suffix.lower()
    return CONTENT_SUFFIX.get((upload.content_type or "").split(";")[0].strip(), ".bin")


def _transcribe_sync(
    app: FastAPI, spec: ModelSpec, payload: bytes, suffix: str, lang: str
) -> dict[str, Any]:
    root: Path = app.state.models_dir
    started = time.perf_counter()

    handle = tempfile.NamedTemporaryFile(delete=False, suffix=suffix)
    try:
        handle.write(payload)
        handle.close()
        tmp_path = Path(handle.name)

        # Decode straight to 16 kHz unless a later stage needs the 48 kHz copy.
        work = audio_mod.decode(tmp_path, audio_mod.TARGET_SR)
        decoded = time.perf_counter()

        audio_16k = work
        resampled = decoded

        engine, _, device = app.state.hub.asr(spec, root)
        loaded = time.perf_counter()

        text = engine.transcribe(audio_16k, lang)
        finished = time.perf_counter()
    finally:
        with suppress(OSError):
            Path(handle.name).unlink()

    seconds = audio_mod.duration(audio_16k)
    asr_seconds = finished - loaded
    timings = {
        "decode": round(decoded - started, 3),
        "resample": 0.0,
        "load": round(loaded - resampled, 3),
        "denoise": None,
        "asr": round(asr_seconds, 3),
        "total": round(finished - started, 3),
    }
    return {
        "model_id": spec.id,
        "lang": lang,
        "device": device,
        "denoised": False,
        "raw": {
            "text": text,
            "duration_s": round(seconds, 2),
            "rtf": round(asr_seconds / seconds, 3) if seconds else None,
            "timings": timings,
        },
        "cleaned": None,
        "translation": None,
    }


def create_app(
    registry: Registry | None = None,
    models_dir: Path | None = None,
    hub: EngineHub | None = None,
    downloads: DownloadManager | None = None,
    warmup: bool = True,
) -> FastAPI:
    reg = registry or load_registry(REGISTRY_PATH)
    root = Path(models_dir) if models_dir else default_models_dir()
    root.mkdir(parents=True, exist_ok=True)

    engine_hub = hub or EngineHub()
    manager = downloads or DownloadManager(reg, root)

    def _warm_up() -> None:
        """Load installed models and run one inference each, so the first real
        request does not pay import + kernel-init cost."""
        try:
            installed = [m for m in reg.filter(task="asr") if m.is_installed(root)]
            if installed:
                spec = min(installed, key=lambda m: m.size_mb)
                engine, _, _ = engine_hub.asr(spec, root)
                engine.transcribe(np.zeros(audio_mod.TARGET_SR, dtype=np.float32), spec.languages[0].code)
                log.info("warmed up %s", spec.id)
        except Exception:  # noqa: BLE001 - a failed warmup must never stop the app
            log.warning("speech warmup failed", exc_info=True)

    def _warm_translator() -> None:
        try:
            installed = [m for m in reg.filter(task="translate") if m.is_installed(root)]
            if not installed:
                return
            spec = min(installed, key=lambda m: m.size_mb)
            engine_hub.translator(spec, root)
            log.info("warmed up translator %s", spec.id)
        except Exception:  # noqa: BLE001
            log.warning("translation warmup failed", exc_info=True)

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        if warmup:
            threading.Thread(target=_warm_up, name="warmup-asr", daemon=True).start()
            threading.Thread(target=_warm_translator, name="warmup-mt", daemon=True).start()
        yield
        engine_hub.unload_all()

    app = FastAPI(title="Native Whisper", version=__version__, lifespan=lifespan)
    app.state.registry = reg
    app.state.models_dir = root
    app.state.hub = engine_hub
    app.state.downloads = manager

    # -- models ------------------------------------------------------------

    @app.get("/api/languages")
    def languages() -> list[dict[str, Any]]:
        return reg.languages(root)

    @app.get("/api/models")
    def models(lang: str | None = None, task: str | None = None) -> list[dict[str, Any]]:
        if task is not None and task not in {"asr", "translate"}:
            raise HTTPException(status_code=400, detail="task must be 'asr' or 'translate'")
        if lang is not None and not re.fullmatch(r"[a-z]{2,3}", lang):
            raise HTTPException(status_code=400, detail="lang must be a 3-letter code")
        return [spec.public(root) for spec in reg.filter(lang=lang, task=task)]

    @app.post("/api/models/{model_id}/download", status_code=202)
    def download(model_id: str) -> JSONResponse:
        _spec_or_404(reg, model_id)
        status = manager.start(model_id)
        if status["state"] == "error":
            # Immediate refusals (gated without a token, offline) are 4xx so the
            # UI can show the reason instead of an empty progress bar.
            raise HTTPException(status_code=409, detail=status["error"] or "download refused")
        return JSONResponse(status_code=202, content=status)

    @app.get("/api/models/{model_id}/status")
    def status(model_id: str) -> dict[str, Any]:
        _spec_or_404(reg, model_id)
        return manager.status(model_id)

    @app.delete("/api/models/{model_id}")
    def delete(model_id: str) -> dict[str, Any]:
        _spec_or_404(reg, model_id)
        try:
            removed = manager.delete(model_id)
        except ModelBusy as exc:
            raise HTTPException(status_code=409, detail=str(exc)) from None
        return {"id": model_id, "deleted": removed}

    # -- speech ------------------------------------------------------------

    @app.post("/api/transcribe")
    async def transcribe(
        audio: UploadFile = File(...),
        model_id: str = Form(...),
        lang: str = Form(...),
        denoise: bool = Form(False),
        compare: bool = Form(False),
    ) -> dict[str, Any]:
        spec = _spec_or_404(reg, model_id)
        if spec.task != "asr":
            raise HTTPException(status_code=400, detail=f"{spec.id} is not a speech model")
        if spec.language(lang) is None:
            raise HTTPException(
                status_code=400,
                detail=f"{spec.id} does not support {lang}",
            )
        _check_installed(spec, root)
        if denoise:
            raise HTTPException(
                status_code=501,
                detail="denoising arrives in phase 4; transcribe without it for now",
            )
        if compare:
            # Nothing to compare against while denoising is off.
            compare = False

        payload = await audio.read()
        if not payload:
            raise HTTPException(status_code=400, detail="the uploaded file is empty")
        if len(payload) > MAX_UPLOAD_BYTES:
            raise HTTPException(status_code=413, detail="audio file is larger than 40 MB")

        suffix = _suffix_for(audio)
        try:
            return await run_in_threadpool(_transcribe_sync, app, spec, payload, suffix, lang)
        except audio_mod.AudioError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from None
        except HTTPException:
            raise
        except Exception as exc:  # noqa: BLE001 - surface a useful message, not a traceback
            log.exception("transcription failed")
            raise HTTPException(status_code=500, detail=f"transcription failed: {exc}") from None

    @app.post("/api/translate")
    async def translate(payload: TranslateRequest) -> dict[str, Any]:
        spec = _spec_or_404(reg, payload.model_id)
        if spec.task != "translate":
            raise HTTPException(status_code=400, detail=f"{spec.id} is not a translation model")
        if spec.language(payload.src) is None:
            raise HTTPException(status_code=400, detail=f"{spec.id} does not support {payload.src}")
        if spec.language(payload.tgt) is None:
            raise HTTPException(status_code=400, detail=f"{spec.id} does not support {payload.tgt}")
        if payload.src == payload.tgt:
            raise HTTPException(status_code=400, detail="source and target languages are the same")
        _check_installed(spec, root)

        text = payload.text.strip()
        if not text:
            raise HTTPException(status_code=400, detail="nothing to translate")

        try:
            translator, load_seconds = await run_in_threadpool(
                app.state.hub.translator, spec, root
            )
            started = time.perf_counter()
            result = await run_in_threadpool(translator.translate, text, payload.src, payload.tgt)
            elapsed = time.perf_counter() - started
        except HTTPException:
            raise
        except Exception as exc:  # noqa: BLE001
            log.exception("translation failed")
            raise HTTPException(status_code=500, detail=f"translation failed: {exc}") from None

        return {
            "translation": result,
            "src": payload.src,
            "tgt": payload.tgt,
            "model_id": spec.id,
            "timings": {"load": round(load_seconds, 3), "translate": round(elapsed, 3)},
        }

    @app.exception_handler(audio_mod.AudioError)
    def audio_error(_request, exc: audio_mod.AudioError) -> JSONResponse:
        return JSONResponse(status_code=400, content={"detail": str(exc)})

    # -- static page -------------------------------------------------------

    def _shell_response(route_path: str = ""):
        """Serve the exported Next.js page when it has been built."""
        page = (
            FRONTEND_OUT_DIR / route_path / "index.html"
            if route_path
            else FRONTEND_OUT_DIR / "index.html"
        )
        if page.is_file():
            return FileResponse(page)
        return HTMLResponse(PLACEHOLDER_HTML, status_code=503)

    @app.get("/", include_in_schema=False)
    def index():
        return _shell_response()

    for _path, _route in (
        ("/transcribe", "transcribe"),
        ("/translate", "translate"),
        ("/settings", "settings"),
    ):
        app.add_api_route(
            _path,
            lambda _route=_route: _shell_response(_route),
            methods=["GET"],
            include_in_schema=False,
        )

    @app.get("/favicon.ico", include_in_schema=False)
    @app.get("/favicon.svg", include_in_schema=False)
    def favicon():
        icon = FRONTEND_OUT_DIR / "favicon.svg"
        if icon.is_file():
            return FileResponse(icon)
        return JSONResponse(status_code=204, content=None)

    # Serve the rest of the static export (Next chunks, RSC payloads, etc.).
    if FRONTEND_OUT_DIR.is_dir():
        out_root = FRONTEND_OUT_DIR.resolve()

        def _alias_export_file(raw_path: str) -> Path | None:
            """Next's static export writes RSC segment files in directories such
            as ``transcribe/__next.transcribe/__PAGE__.txt`` while the client
            requests them flattened as ``transcribe/__next.transcribe.__PAGE__.txt``.
            Resolve both shapes so client navigation/prefetch has no 404s."""
            candidates = [raw_path]
            parts = raw_path.split("/")
            for index, segment in enumerate(parts):
                match = re.match(r"^(__next\.[^.]+)\.(.+)$", segment)
                if match:
                    candidates.append(
                        "/".join([*parts[:index], match.group(1), match.group(2)])
                    )
                    break
            for candidate in candidates:
                try:
                    resolved = (out_root / candidate).resolve()
                except OSError:
                    continue
                if (resolved == out_root or out_root in resolved.parents) and resolved.is_file():
                    return resolved
            return None

        @app.middleware("http")
        async def serve_export_aliases(request: Request, call_next):
            raw_path = request.url.path.lstrip("/")
            if raw_path.endswith(".txt") and "__next." in raw_path:
                alias = _alias_export_file(raw_path)
                if alias is not None:
                    return FileResponse(alias)
            return await call_next(request)

        app.mount("/", StaticFiles(directory=str(FRONTEND_OUT_DIR), html=True), name="web")

    return app


app = create_app()


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("app.main:app", host="127.0.0.1", port=8000, reload=False)
