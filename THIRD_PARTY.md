# Third-party models, data and licences

No model weights are stored in this repository. Every model is downloaded from
Hugging Face at runtime into `./models/<id>/` (gitignored) and pinned to a
commit in `app/models.json`. Nothing is re-hosted, and no part of SunflowerASR
is redistributed here.

## Speech recognition

| Registry id | Model | Licence | Gated | Accuracy as published |
|---|---|---|---|---|
| `whisper-tiny` | [openai/whisper-tiny](https://huggingface.co/openai/whisper-tiny) | Apache-2.0 | no | 100.9 WER Swahili, FLEURS (Whisper paper Table 13) |
| `whisper-small` | [openai/whisper-small](https://huggingface.co/openai/whisper-small) | Apache-2.0 | no | 73.7 WER Swahili, FLEURS (Whisper paper Table 13) |
| `whisper-small-tsn` | [misterkissi/whisper-small-setswana](https://huggingface.co/misterkissi/whisper-small-setswana) | CC-BY-NC-SA-4.0 | no | 48.04 WER, author eval split (undocumented test set) |
| `whisper-turbo-tsn` | [dsfsi-anv/whisper-large-v3-turbo-anv-tsn](https://huggingface.co/dsfsi-anv/whisper-large-v3-turbo-anv-tsn) | MIT | no | 16.88 WER, author eval split (1 epoch, 1000 steps) |
| `sunflower-asr` | [Sunbird/SunflowerASR-51-african-languages](https://huggingface.co/Sunbird/SunflowerASR-51-african-languages) | Apache-2.0 | yes (terms) | 11.6 WER Tswana / 10.8 Swahili on AfriVox-v2; 35.3 / 24.6 on SimbaBench; 9.3 / 15.3 on Sunbird Speech Benchmark |
| `sauti-nemo` | [msingiai/sauti-nemo-tdt-0.6b](https://huggingface.co/msingiai/sauti-nemo-tdt-0.6b) | CC-BY-4.0 | yes (terms) | 13.83 WER Swahili, MsingiAI technical report |

Accuracy figures come from different test sets and are **not comparable across
rows**. SunflowerASR's Tswana number moves from 9.3 to 35.3 depending on the
benchmark, which is why the UI always prints the benchmark next to the number.

Credits:

- **OpenAI Whisper** (Radford et al., 2022) for the base models and tokenizer.
- **Sunbird AI** for SunflowerASR, trained on 7,412 hours of African speech plus
  a GRPO pass, and for the Sunbird Speech Benchmark and AfriVox-v2 reporting.
- **DSFSI, University of Pretoria** for the Setswana turbo fine-tune trained on
  the African Next Voices collection.
- **MsingiAI** for the Sauti NeMo TDT Swahili model.
- **misterkissi** for the community whisper-small Setswana checkpoint.

## Translation

| Registry id | Model | Licence | Gated | Notes |
|---|---|---|---|---|
| `nllb-600m` | [JustFrederik/nllb-200-distilled-600M-ct2-int8](https://huggingface.co/JustFrederik/nllb-200-distilled-600M-ct2-int8) | **CC-BY-NC-4.0** | no | CTranslate2 int8 conversion of [facebook/nllb-200-distilled-600M](https://huggingface.co/facebook/nllb-200-distilled-600M). 202 languages; Swahili is `swh_Latn` in FLORES-200, not `swa_Latn`. 647 MB on disk, ~700 MB RAM. |

NLLB's licence forbids commercial use, and the int8 conversion inherits it. A
commercial deployment would need a different translation model; the app keeps
translation behind the same registry so swapping it is a one-entry change.
Per-language translation quality for this distilled checkpoint is not
published, so demo sentences should be checked by a speaker.

Credit to **JustFrederik** for the CTranslate2 conversion and to **Meta AI** for
NLLB-200. The fp32 checkpoint is not shipped or recommended: at 2.5 GB it
crashed under memory pressure on the 16 GB test machine, which is why the int8
conversion is the only translation entry in the registry.

## Denoising

| Component | Licence | Notes |
|---|---|---|
| [DeepFilterNet](https://github.com/Rikorose/DeepFilterNet) 0.5.6 (`deepfilternet` + `deepfilterlib`) | MIT (package metadata) | Optional extra: `uv sync --extra denoise`. Check the pretrained-model terms before redistributing weights. |

## Runtime software

| Component | Licence |
|---|---|
| PyTorch / torchaudio | BSD-3-Clause |
| Transformers, tokenizers, safetensors | Apache-2.0 |
| FastAPI, Starlette, Uvicorn | MIT / BSD-3-Clause |
| huggingface_hub, hf_xet | Apache-2.0 |
| sentencepiece | Apache-2.0 |
| CTranslate2 | MIT |
| ffmpeg | Not bundled. The gyan.dev "essentials" build on this machine is GPLv3; a distributed build should use an LGPL configuration. |

## Data

No African Next Voices audio, no NCHLT audio and no other evaluation audio is
committed to this repository. `eval_audio/`, `models/` and `clips/` are
gitignored, and the only sample clip used by the phase-2 check is the public
`sample1.flac` from `cdn-media.huggingface.co`, fetched on demand.
