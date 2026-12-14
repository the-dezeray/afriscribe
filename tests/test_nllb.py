from __future__ import annotations

import pytest

from app.config import REGISTRY_PATH
from app.engines.nllb import FLORES, NLLBTranslator, TranslationError
from app.registry import load_registry


@pytest.fixture()
def spec():
    return load_registry(REGISTRY_PATH).get("nllb-600m")


def test_every_registry_language_has_a_flores_code(spec):
    missing = [lang.code for lang in spec.languages if lang.code not in FLORES]
    assert missing == []


def test_swahili_is_swh_not_swa():
    # NLLB uses swh_Latn; "swa_Latn" does not exist in FLORES-200.
    assert FLORES["swa"] == "swh_Latn"
    assert FLORES["tsn"] == "tsn_Latn"
    assert FLORES["sot"] == "sot_Latn"


def test_unknown_language_fails_loudly(spec):
    translator = NLLBTranslator(spec)
    with pytest.raises(TranslationError, match="no NLLB language code"):
        translator._flores("zul")


def test_translate_before_load_raises(spec):
    translator = NLLBTranslator(spec)
    with pytest.raises(RuntimeError, match="not loaded"):
        translator.translate("x", "eng", "fra")
