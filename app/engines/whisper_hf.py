"""Whisper ASR through transformers, fully offline once downloaded.

Covered models: stock Whisper, Whisper fine-tunes (Setswana community and
DSFSI), and SunflowerASR (whisper-large-v3 architecture, 51 languages).

Language selection matters. SunflowerASR requires a forced language token
copied from its model card, because whisper does not know tsn/sot. When the
registry carries a token_id we force it; otherwise we use Whisper's own
2-letter code, and for languages Whisper never saw we let the fine-tune run
without a language token rather than pick the wrong one.
"""

from __future__ import annotations

import gc
import logging

import numpy as np

from .. import audio as audio_mod
from ..registry import ModelSpec

log = logging.getLogger(__name__)

# Whisper's own language codes (2 letters). ISO-3 codes from the registry that
# are not in here are either fine-tunes or need an explicit token_id.
# African languages present in Whisper's 99-language head:
WHISPER_CODES = {
    "eng": "en",
    "fra": "fr",
    "nld": "nl",
    "swa": "sw",
    "afr": "af",
    "amh": "am",
    "ara": "ar",
    "hau": "ha",
    "lin": "ln",
    "mlg": "mg",
    "por": "pt",
    "sna": "sn",
    "som": "so",
    "yor": "yo",
}


class WhisperHFEngine:
    def __init__(self, spec: ModelSpec):
        self.spec = spec
        self.device = "cpu"
        self._processor = None
        self._model = None
        self._dtype = None

    # -- lifecycle ----------------------------------------------------------

    def load(self, model_dir: str, device: str) -> None:
        import torch
        from transformers import AutoModelForSpeechSeq2Seq, AutoProcessor

        # The pad==eos warning from whisper generation is noise for this app.
        logging.getLogger("transformers.generation.utils").setLevel(logging.ERROR)

        self.device = device
        self._dtype = torch.float16 if device.startswith("cuda") else torch.float32
        try:
            self._processor = AutoProcessor.from_pretrained(model_dir, local_files_only=True)
        except Exception:
            # Some community fine-tunes ship only processor_config.json with a
            # nested feature_extractor block and no preprocessor_config.json.
            import json
            from pathlib import Path

            from transformers import AutoTokenizer, WhisperFeatureExtractor, WhisperProcessor

            cfg_path = Path(model_dir) / "processor_config.json"
            if not cfg_path.is_file():
                raise
            raw_cfg = json.loads(cfg_path.read_text(encoding="utf-8"))
            fe_cfg = dict(raw_cfg.get("feature_extractor") or {})
            fe_cfg.pop("feature_extractor_type", None)
            feature_extractor = WhisperFeatureExtractor(**fe_cfg)
            tokenizer = AutoTokenizer.from_pretrained(model_dir, local_files_only=True)
            self._processor = WhisperProcessor(feature_extractor=feature_extractor, tokenizer=tokenizer)
        self._model = AutoModelForSpeechSeq2Seq.from_pretrained(
            model_dir,
            local_files_only=True,
            dtype=self._dtype,
            low_cpu_mem_usage=True,
        )
        self._model.to(device)
        self._model.eval()
        # The shipped generation_config forces a null language token, which is
        # both deprecated and wrong for forcing our own token later.
        self._model.generation_config.forced_decoder_ids = None
        self._warm()
        log.info("loaded %s on %s", self.spec.id, device)

    def unload(self) -> None:
        self._model = None
        self._processor = None
        gc.collect()
        try:
            import torch

            if torch.cuda.is_available():
                torch.cuda.empty_cache()
        except Exception:  # noqa: BLE001 - unloading must never raise
            pass

    # -- inference ----------------------------------------------------------

    def transcribe(self, audio_16k: np.ndarray, lang: str) -> str:
        import torch

        if self._model is None or self._processor is None:
            raise RuntimeError(f"{self.spec.id} is not loaded")
        if audio_16k.size < int(0.1 * audio_mod.TARGET_SR):
            return ""

        language_token = self._language_token(lang)
        whisper_code = WHISPER_CODES.get(lang)
        parts: list[str] = []

        for chunk in audio_mod.split(audio_16k, audio_mod.TARGET_SR):
            features = self._processor(
                chunk, sampling_rate=audio_mod.TARGET_SR, return_tensors="pt"
            ).input_features.to(self.device, dtype=self._dtype)

            kwargs: dict = {"max_new_tokens": 440, "num_beams": 1}
            if language_token is not None:
                forced = [[1, language_token]]
                tokenizer = self._processor.tokenizer
                task_id = tokenizer.convert_tokens_to_ids("<|transcribe|>")
                if task_id is not None and task_id != tokenizer.unk_token_id:
                    forced.append([2, int(task_id)])
                    no_ts_id = tokenizer.convert_tokens_to_ids("<|notimestamps|>")
                    if no_ts_id is not None and no_ts_id != tokenizer.unk_token_id:
                        forced.append([3, int(no_ts_id)])
                kwargs["forced_decoder_ids"] = forced
            elif whisper_code:
                kwargs["language"] = whisper_code
            # else: no token - the audio conditions the fine-tune. Forcing a
            # language Whisper never saw would be worse than saying nothing.

            with torch.inference_mode():
                ids = self._model.generate(features, **kwargs)

            text = self._processor.batch_decode(ids, skip_special_tokens=True)[0]
            text = " ".join(text.split())
            if text:
                parts.append(text)

        return " ".join(parts)

    def _warm(self) -> None:
        """One cheap forward pass so the first user request is not the slow one."""
        import torch

        try:
            features = self._processor(
                np.zeros(audio_mod.TARGET_SR, dtype=np.float32),
                sampling_rate=audio_mod.TARGET_SR,
                return_tensors="pt",
            ).input_features.to(self.device, dtype=self._dtype)
            with torch.inference_mode():
                self._model.generate(features, max_new_tokens=1, language="en")
        except Exception:  # noqa: BLE001 - warmup is best effort
            log.debug("warmup inference failed", exc_info=True)

    def _language_token(self, lang: str) -> int | None:
        spec_lang = self.spec.language(lang)
        if spec_lang and spec_lang.token_id is not None:
            return spec_lang.token_id
        tokenizer = self._processor.tokenizer
        token_id = tokenizer.convert_tokens_to_ids(f"<|{lang}|>")
        if token_id is None or token_id == tokenizer.unk_token_id:
            return None
        return int(token_id)
