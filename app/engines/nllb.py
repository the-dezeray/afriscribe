"""NLLB-200 translation.

NLLB does not use ISO-639-3 codes: it uses FLORES-200 codes such as tsn_Latn
and swh_Latn. The mapping is resolved against the tokenizer at load time and an
unknown language fails loudly, so a typo can never silently translate to the
wrong target language.
"""

from __future__ import annotations

import gc
import logging
from typing import Any

from ..registry import ModelSpec

log = logging.getLogger(__name__)

# ISO-639-3 (registry) -> FLORES-200 (NLLB).
FLORES = {
    "aeb": "aeb_Arab",
    "afr": "afr_Latn",
    "aka": "aka_Latn",
    "amh": "amh_Ethi",
    "ara": "arb_Arab",
    "ary": "ary_Arab",
    "arz": "arz_Arab",
    "bam": "bam_Latn",
    "bem": "bem_Latn",
    "dik": "dik_Latn",
    "dyu": "dyu_Latn",
    "eng": "eng_Latn",
    "ewe": "ewe_Latn",
    "fon": "fon_Latn",
    "fra": "fra_Latn",
    "ful": "fuv_Latn",
    "hau": "hau_Latn",
    "ibo": "ibo_Latn",
    "kab": "kab_Latn",
    "kam": "kam_Latn",
    "kbp": "kbp_Latn",
    "kea": "kea_Latn",
    "kik": "kik_Latn",
    "kin": "kin_Latn",
    "kmb": "kmb_Latn",
    "knc": "knc_Latn",
    "kon": "kon_Latn",
    "lin": "lin_Latn",
    "lua": "lua_Latn",
    "lug": "lug_Latn",
    "luo": "luo_Latn",
    "mlg": "plt_Latn",
    "mos": "mos_Latn",
    "nld": "nld_Latn",
    "nso": "nso_Latn",
    "nus": "nus_Latn",
    "nya": "nya_Latn",
    "orm": "gaz_Latn",
    "por": "por_Latn",
    "run": "run_Latn",
    "sag": "sag_Latn",
    "sna": "sna_Latn",
    "som": "som_Latn",
    "sot": "sot_Latn",
    "ssw": "ssw_Latn",
    "swa": "swh_Latn",
    "taq": "taq_Latn",
    "tir": "tir_Ethi",
    "tsn": "tsn_Latn",
    "tso": "tso_Latn",
    "tum": "tum_Latn",
    "twi": "twi_Latn",
    "tzm": "tzm_Tfng",
    "umb": "umb_Latn",
    "wol": "wol_Latn",
    "xho": "xho_Latn",
    "yor": "yor_Latn",
    "zul": "zul_Latn",
}


class TranslationError(RuntimeError):
    pass


class NLLBTranslator:
    def __init__(self, spec: ModelSpec):
        self.spec = spec
        self._tokenizer = None
        self._model = None

    def load(self, model_dir: str, device: str) -> None:
        import torch
        from transformers import AutoModelForSeq2SeqLM, AutoTokenizer

        self._tokenizer = AutoTokenizer.from_pretrained(model_dir, local_files_only=True)
        self._model = AutoModelForSeq2SeqLM.from_pretrained(
            model_dir,
            local_files_only=True,
            dtype=torch.float32,
            low_cpu_mem_usage=True,
        )
        self._model.to(device)
        self._model.eval()
        self._validate_languages()
        self._warm()
        log.info("loaded %s on %s", self.spec.id, device)

    def _warm(self) -> None:
        """One short translation so the first user request is not the slow one."""
        try:
            self.translate("hello", "eng", "fra")
        except Exception:  # noqa: BLE001 - best effort
            log.debug("translation warmup failed", exc_info=True)

    def unload(self) -> None:
        self._model = None
        self._tokenizer = None
        gc.collect()

    def translate(self, text: str, src: str, tgt: str) -> str:
        import torch

        if self._model is None or self._tokenizer is None:
            raise RuntimeError(f"{self.spec.id} is not loaded")
        text = text.strip()
        if not text:
            return ""

        src_code = self._flores(src)
        tgt_code = self._flores(tgt)
        self._tokenizer.src_lang = src_code
        inputs = self._tokenizer(text, return_tensors="pt", truncation=True, max_length=512)
        inputs = {key: value.to(self._model.device) for key, value in inputs.items()}
        forced = self._tokenizer.convert_tokens_to_ids(tgt_code)
        if forced is None or forced == self._tokenizer.unk_token_id:
            raise TranslationError(f"tokenizer does not know target language {tgt_code}")

        with torch.inference_mode():
            generated = self._model.generate(
                **inputs,
                forced_bos_token_id=forced,
                max_new_tokens=256,
                num_beams=3,
            )
        return self._tokenizer.batch_decode(generated, skip_special_tokens=True)[0].strip()

    # -- internals ----------------------------------------------------------

    def _flores(self, code: str) -> str:
        try:
            return FLORES[code]
        except KeyError:
            raise TranslationError(
                f"no NLLB language code mapped for {code!r}; known: {sorted(FLORES)}"
            ) from None

    def _validate_languages(self) -> None:
        """Fail at load, not mid-demo, if the checkpoint lacks a language we ship."""
        known: Any = getattr(self._tokenizer, "lang_code_to_id", None)
        if not isinstance(known, dict):
            return
        for lang in self.spec.languages:
            flores = self._flores(lang.code)
            if flores not in known:
                raise TranslationError(
                    f"{self.spec.id} tokenizer has no language token {flores} for {lang.code}"
                )
