"""NLLB-200 via CTranslate2 (int8).

Same FLORES-200 language handling as the transformers engine, but inference
runs in CTranslate2's C++ runtime: ~1/4 the RAM of fp32 and much faster on CPU,
which matters because fp32 NLLB crashes under memory pressure on this machine.

Target language is passed as a target prefix token, which is how NLLB's
converted checkpoints expect it.
"""

from __future__ import annotations

import gc
import logging
import os

from ..registry import ModelSpec
from .nllb import FLORES, TranslationError

log = logging.getLogger(__name__)


class NLLBCT2Translator:
    def __init__(self, spec: ModelSpec):
        self.spec = spec
        self._tokenizer = None
        self._translator = None

    def load(self, model_dir: str, device: str) -> None:
        import ctranslate2
        from transformers import AutoTokenizer

        # transformers warns about a regex in the tokenizer config and suggests
        # fix_mistral_regex=True. That flag raises TypeError on NLLB's Metaspace
        # tokenizer, and the warning does not apply to it, so the default stands.
        self._tokenizer = AutoTokenizer.from_pretrained(model_dir, local_files_only=True)
        threads = max(1, min(4, os.cpu_count() or 1))
        self._translator = ctranslate2.Translator(
            model_dir,
            device="cpu",
            compute_type="int8",
            inter_threads=1,
            intra_threads=threads,
        )
        self._validate_languages()
        self._warm()
        log.info("loaded %s with ctranslate2 int8", self.spec.id)

    def unload(self) -> None:
        self._translator = None
        self._tokenizer = None
        gc.collect()

    def translate(self, text: str, src: str, tgt: str) -> str:
        if self._translator is None or self._tokenizer is None:
            raise RuntimeError(f"{self.spec.id} is not loaded")
        text = text.strip()
        if not text:
            return ""

        src_code = self._flores(src)
        tgt_code = self._flores(tgt)
        self._tokenizer.src_lang = src_code
        token_ids = self._tokenizer.encode(text)[:500]
        source_tokens = self._tokenizer.convert_ids_to_tokens(token_ids)

        results = self._translator.translate_batch(
            [source_tokens],
            target_prefix=[[tgt_code]],
            beam_size=3,
            max_decoding_length=256,
        )
        if not results or not results[0].hypotheses:
            raise TranslationError("CTranslate2 returned no hypothesis")

        tokens = list(results[0].hypotheses[0])
        if tokens and tokens[0] == tgt_code:
            tokens = tokens[1:]
        ids = self._tokenizer.convert_tokens_to_ids(tokens)
        return self._tokenizer.decode(ids, skip_special_tokens=True).strip()

    # -- internals ----------------------------------------------------------

    def _warm(self) -> None:
        try:
            self.translate("hello", "eng", "fra")
        except Exception:  # noqa: BLE001 - best effort
            log.debug("translation warmup failed", exc_info=True)

    def _flores(self, code: str) -> str:
        try:
            return FLORES[code]
        except KeyError:
            raise TranslationError(
                f"no NLLB language code mapped for {code!r}; known: {sorted(FLORES)}"
            ) from None

    def _validate_languages(self) -> None:
        known = getattr(self._tokenizer, "lang_code_to_id", None)
        if not isinstance(known, dict) or not known:
            return
        for lang in self.spec.languages:
            flores = self._flores(lang.code)
            if flores not in known:
                raise TranslationError(
                    f"{self.spec.id} tokenizer has no language token {flores} for {lang.code}"
                )
