"""Engine interfaces.

The API only ever talks to these two protocols, which keeps the web layer
testable without weights (the tests inject a stub).
"""

from __future__ import annotations

from typing import Protocol, runtime_checkable

import numpy as np


@runtime_checkable
class ASREngine(Protocol):
    def load(self, model_dir: str, device: str) -> None: ...

    def transcribe(self, audio_16k: np.ndarray, lang: str) -> str: ...

    def unload(self) -> None: ...


@runtime_checkable
class Translator(Protocol):
    def load(self, model_dir: str, device: str) -> None: ...

    def translate(self, text: str, src: str, tgt: str) -> str: ...

    def unload(self) -> None: ...
