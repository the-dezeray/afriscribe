"""Paths and process-wide settings.

AFRISCRIBE_MODELS_DIR lets tests and the demo point downloads at a scratch
directory. Default is ./models next to the repo root, which is gitignored.
"""

from __future__ import annotations

import os
from pathlib import Path

APP_DIR = Path(__file__).resolve().parent
ROOT_DIR = APP_DIR.parent
REGISTRY_PATH = APP_DIR / "models.json"
STATIC_DIR = APP_DIR / "static"


def models_dir() -> Path:
    raw = os.environ.get("AFRISCRIBE_MODELS_DIR")
    return Path(raw).expanduser().resolve() if raw else ROOT_DIR / "models"
