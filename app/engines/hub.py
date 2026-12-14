"""Keeps at most one ASR model and one translator in memory."""

from __future__ import annotations

import threading
import time
from pathlib import Path
from typing import Callable

from ..registry import ModelSpec
from .base import ASREngine, Translator


def resolve_device(spec: ModelSpec) -> str:
    if spec.device == "gpu_recommended":
        try:
            import torch

            if torch.cuda.is_available():
                return "cuda"
        except Exception:  # noqa: BLE001
            pass
    return "cpu"


def build_asr(spec: ModelSpec) -> ASREngine:
    if spec.engine == "whisper_hf":
        from .whisper_hf import WhisperHFEngine

        return WhisperHFEngine(spec)
    if spec.engine == "nemo_asr":
        from .nemo_asr import NemoASREngine

        return NemoASREngine(spec)
    raise ValueError(f"no ASR engine for {spec.engine!r}")


def build_translator(spec: ModelSpec) -> Translator:
    if spec.engine == "nllb":
        from .nllb import NLLBTranslator

        return NLLBTranslator(spec)
    if spec.engine == "nllb_ct2":
        from .nllb_ct2 import NLLBCT2Translator

        return NLLBCT2Translator(spec)
    raise ValueError(f"no translation engine for {spec.engine!r}")


class EngineHub:
    """One ASR slot, one translator slot, serialised loads."""

    def __init__(
        self,
        asr_factory: Callable[[ModelSpec], ASREngine] | None = None,
        translator_factory: Callable[[ModelSpec], Translator] | None = None,
    ):
        self._asr_factory = asr_factory or build_asr
        self._mt_factory = translator_factory or build_translator
        self._asr: tuple[str, ASREngine] | None = None
        self._mt: tuple[str, Translator] | None = None
        self._asr_lock = threading.RLock()
        self._mt_lock = threading.RLock()

    @property
    def asr_id(self) -> str | None:
        return self._asr[0] if self._asr else None

    @property
    def translator_id(self) -> str | None:
        return self._mt[0] if self._mt else None

    def asr(self, spec: ModelSpec, models_dir: Path) -> tuple[ASREngine, float, str]:
        with self._asr_lock:
            if self._asr and self._asr[0] == spec.id:
                return self._asr[1], 0.0, resolve_device(spec)
            started = time.perf_counter()
            self._drop_asr()
            engine = self._asr_factory(spec)
            engine.load(str(spec.local_dir(models_dir)), resolve_device(spec))
            self._asr = (spec.id, engine)
            return engine, time.perf_counter() - started, resolve_device(spec)

    def translator(self, spec: ModelSpec, models_dir: Path) -> tuple[Translator, float]:
        with self._mt_lock:
            if self._mt and self._mt[0] == spec.id:
                return self._mt[1], 0.0
            started = time.perf_counter()
            self._drop_mt()
            translator = self._mt_factory(spec)
            translator.load(str(spec.local_dir(models_dir)), resolve_device(spec))
            self._mt = (spec.id, translator)
            return translator, time.perf_counter() - started

    def unload_all(self) -> None:
        with self._asr_lock:
            self._drop_asr()
        with self._mt_lock:
            self._drop_mt()

    def _drop_asr(self) -> None:
        if self._asr:
            try:
                self._asr[1].unload()
            finally:
                self._asr = None

    def _drop_mt(self) -> None:
        if self._mt:
            try:
                self._mt[1].unload()
            finally:
                self._mt = None
