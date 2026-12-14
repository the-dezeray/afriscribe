from __future__ import annotations

import pytest

from app.config import REGISTRY_PATH
from app.engines.nllb import TranslationError
from app.engines.nllb_ct2 import NLLBCT2Translator
from app.registry import load_registry


@pytest.fixture()
def spec():
    return load_registry(REGISTRY_PATH).get("nllb-600m")


def test_registry_points_at_the_ct2_checkpoint(spec):
    assert spec.engine == "nllb_ct2"
    assert "ct2-int8" in spec.repo
    assert spec.size_mb < 1000


def test_unknown_language_fails_loudly(spec):
    translator = NLLBCT2Translator(spec)
    with pytest.raises(TranslationError, match="no NLLB language code"):
        translator._flores("zul")


def test_translate_before_load_raises(spec):
    translator = NLLBCT2Translator(spec)
    with pytest.raises(RuntimeError, match="not loaded"):
        translator.translate("x", "eng", "fra")
