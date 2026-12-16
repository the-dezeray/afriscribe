# Native Whisper

**Offline African-language speech transcription and translation, running entirely on your own machine.**

Native Whisper is a local-first web app that turns spoken audio in African languages into text and translates that text between African languages and English/French — with no audio, transcript, or text ever leaving the computer during inference. Models are downloaded once from Hugging Face (pinned to exact commits) and then run 100% offline on CPU.

---

## The problem

Most speech and translation tools are cloud APIs. For African languages that means:

- Poor coverage for languages like Setswana, Sesotho, Acholi, Lingala, Luganda, Shona, Wolof, Hausa, Yoruba, Igbo, Zulu, Xhosa, and dozens more.
- Audio of sensitive conversations (health, legal, civic, journalistic) being uploaded to third-party servers.
- Requiring constant internet access and per-minute API fees.
- No visibility into which model produced a result or how accurate it is claimed to be.

Native Whisper is a single local app that fixes all four: a curated, licence-aware registry of African-language speech and translation models; a friendly UI anyone can use; honest per-model metrics shown next to every result; and an offline-by-design runtime.

---

## What it does

### 1. Speech-to-text (transcription)

- **Record** directly in the browser with a live input-level meter, or **upload / drag-and-drop** an audio file (WAV, MP3, OGG, WebM, M4A, FLAC — anything ffmpeg can decode, up to 40 MB).
- Audio is auto-transcribed after upload/record, and recording can be toggled with **Ctrl + Space**.
- Arbitrary-length audio is decoded to 16 kHz mono and split into ≤30 s chunks, cutting at the quietest point so words are not sliced in half.
- Choose your **country & language**; the app suggests models that support it and hides ones that don't.
- Result card shows the transcript, which model ran, device, language, audio duration, and timing breakdown.

### 2. Translation

- Translate text (typed, pasted, or pulled from your **last transcript** in one click) between **58 languages** via NLLB-200 distilled 600M in CTranslate2 int8.
- Covers 54 African languages and lingua francas: Setswana, Sesotho, Swahili, Hausa, Yoruba, Igbo, Amharic, Tigrinya, Oromo, Somali, Lingala, Luganda, Kinyarwanda, Shona, Zulu, Xhosa, Wolof, Bambara, Malagasy, Afrikaans, and more — plus English, French, Dutch, Portuguese and Arabic variants.
- Quantised int8 runtime keeps memory around ~700 MB instead of 2.5 GB and runs fast on CPU.
- One-click language swap, flag/country indicators, and translation timing shown with the result.

### 3. Model manager

- **48 curated model entries** in `app/models.json`: **47 ASR** models and **1 translation** model, covering **71 languages**.
- Every entry is validated at startup (repo, pinned commit SHA, licence, gated flag, size, allow-patterns, languages) so the registry cannot contradict itself.
- **Download on demand** from Hugging Face with live byte-level progress, cancellation-safe temp handling, and clear errors for gated models (needs `HF_TOKEN`) or offline mode.
- **Install markers** pin each local copy to the exact repo + revision — changing a registry entry never leaves a stale "installed" model behind.
- **Delete** downloaded models from Settings to reclaim disk space (blocked while a download is in progress).
- Gated models surface actionable instructions instead of failing silently.

### 4. Local-first UX

- **Dashboard** with live download progress and recent transcript/translation history.
- **Onboarding** guide on first run; preferences, history (last 30 entries), selected language and chosen models persist in `localStorage`.
- **Settings**: country/language picker, installed-model storage usage with one-click removal, replay onboarding, clear history.
- **Honest metrics**: model cards always display the benchmark/test set next to any WER figure, and flag unmeasured languages rather than inventing numbers. Accuracy figures from different test sets are explicitly labelled not comparable.
- Clean, responsive, accessible UI (Next.js + Tailwind), bundled into the backend as a static export so production is a single FastAPI process.

---

## Model coverage

| Category | Examples | Notes |
|---|---|---|
| Stock Whisper | `whisper-tiny`, `whisper-small`, `whisper-large-v3-turbo` | Baselines; 99-language head, weak on many African languages |
| African fine-tunes (WAXAL) | `waxal-ach`, `waxal-aka`, `waxal-amh`, `waxal-dag`, `waxal-ewe`, `waxal-ful`, `waxal-lin`, `waxal-lug`, `waxal-mlg`, `waxal-orm`, `waxal-sna`, `waxal-tir`, … | Whisper-small fine-tunes for 16 African languages from the WAXAL corpus |
| Dedicated community / lab models | `whisper-turbo-tsn`, `whisper-small-tsn`, `sunflower-asr` (51 African languages), `sauti-nemo` (Swahili NeMo TDT), `paza-whisper-turbo` (Kenyan languages), `buzzasr-nso`, `buzzasr-nya`, `whisper-small-hau`, `whisper-small-yor`, `whisper-small-zul`, `whisper-small-xho`, `whisper-small-swa`, … | Setswana, Sesotho, Swahili, Hausa, Yoruba, Igbo, Zulu, Xhosa, Shona, Wolof, Bambara, Bemba, Umbundu, Krio, Kabyle, Kinjarwanda, Somali and more |
| Translation | `nllb-600m` (NLLB-200 distilled 600M, CTranslate2 int8) | 58 languages (54 African + lingua francas) |

Full per-model licences, sources, sizes, and published accuracy are in [`THIRD_PARTY.md`](THIRD_PARTY.md) and `app/models.json`. No weights are stored in this repo; everything is fetched from Hugging Face at runtime and pinned by commit.

---

## Why it fits a hackathon

- **Real, underserved impact**: gives languages with little or no commercial ASR/MT coverage a usable local tool.
- **Privacy by architecture**: only the download endpoints touch the network. Transcription and translation read from `./models` and never call out — easy to demonstrate by pulling the network cable.
- **No cloud cost / no GPU required**: int8 translation and small Whisper models run on ordinary CPU laptops.
- **Model-agnostic registry**: adding a new model is one JSON entry — no code changes. Swapping engines or licences is trivial.
- **Demo-ready UX**: record → transcript → one-click translate to another African language, fully offline, on a laptop.
- **Transparent and honest**: benchmark source shown next to every accuracy number, licence and gating surfaced in the UI, and third-party credits documented.

---

## Architecture

```
frontend/  Next.js (App Router) + Tailwind  → static export in frontend/out, served by FastAPI
app/
  main.py        FastAPI API + static UI serving, warmup, validation
  registry.py    models.json schema validation, install markers, language/country metadata
  downloads.py   threaded Hugging Face snapshot downloads with byte progress
  audio.py       ffmpeg decoding, quiet-point chunking, resampling
  engines/
    whisper_hf.py   Whisper + fine-tunes + SunflowerASR via transformers (offline)
    nllb.py         FLORES-200 language mapping / NLLB helpers
    nllb_ct2.py     NLLB-200 CTranslate2 int8 runtime
    hub.py          engine cache / lifecycle
scripts/
  dev.py             run FastAPI (:8000) + Next.js dev (:3000) together
  check_env.py       environment sanity check
  check_transcribe.py / check_translate.py / check_offline_load.py   smoke tests
```

### API overview

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/languages` | Languages with model counts, install status, task coverage, country mapping |
| `GET` | `/api/models?lang=&task=` | Model registry filtered by language (`asr`/`translate`) |
| `POST` | `/api/models/{id}/download` | Start a Hugging Face download (202 + progress polling) |
| `GET` | `/api/models/{id}/status` | Download status, bytes, percent, errors |
| `DELETE` | `/api/models/{id}` | Remove an installed model |
| `POST` | `/api/transcribe` | Multipart audio + `model_id` + `lang` → transcript, duration, RTF, timings |
| `POST` | `/api/translate` | JSON `{text, src, tgt, model_id}` → translation + timings |

Interactive OpenAPI docs at `/docs` when the backend is running.

---

## Running it

**Requirements:** Python 3.11, [`uv`](https://docs.astral.sh/uv/), Node.js + `pnpm`, and `ffmpeg` on `PATH`.

```bash
# Backend dependencies
uv sync

# Frontend (first time)
cd frontend && pnpm install && cd ..

# Development: starts FastAPI on :8000 and Next.js on :3000
.venv/Scripts/python scripts/dev.py        # Windows
.venv/bin/python scripts/dev.py            # macOS / Linux

# Production-style single process (after building the UI)
cd frontend && pnpm build && cd ..
.venv/Scripts/python -m app.main           # serves UI + API on http://127.0.0.1:8000
```

Optional extras:

```bash
uv sync --extra denoise   # DeepFilterNet noise reduction (planned integration)
uv sync --extra stretch   # NeMo toolkit for NeMo-based ASR models (e.g. sauti-nemo)
```

Useful environment variables:

- `NATIVE_WHISPER_MODELS_DIR` — where downloaded models live (default `./models`)
- `HF_TOKEN` — required for gated models (after accepting terms on Hugging Face)
- `HF_HUB_OFFLINE=1` — disables downloads for a strictly offline run

---

## Current limitations / roadmap

- **Denoising and before/after comparison** are not yet wired into the UI/API: `/api/transcribe` returns `501` when `denoise=true` is requested. The audio pipeline and the planned DeepFilterNet integration exist as groundwork.
- **NeMo engine** (`nemo_asr`) is declared in the registry for models like `sauti-nemo`; it requires the optional `stretch` extra and is not yet implemented as a runtime engine.
- **CPU-focused**: some large models (e.g. SunflowerASR 1.55B) are very slow on CPU and marked GPU-recommended.
- **Translation licence**: NLLB-200 is CC-BY-NC-4.0 (non-commercial); commercial deployment needs a different translation entry.
- No speaker diarization, timestamps per word, or subtitle export yet.
- History is stored per-browser in `localStorage` only.

---

## Licences & credits

App code is MIT. Model weights are **not** bundled and remain under their own licences (Apache-2.0, MIT, CC-BY-4.0, CC-BY-SA-4.0, CC-BY-NC-SA-4.0, CC-BY-NC-4.0) — see [`THIRD_PARTY.md`](THIRD_PARTY.md) for the full table and credits to OpenAI Whisper, Sunbird AI, DSFSI, MsingiAI, WAXAL, Meta NLLB, and the other model authors.
