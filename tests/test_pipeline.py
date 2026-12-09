"""Tests for preprocessing, augmentation and attention. Run: python3 -m pytest -q"""
import sys
from pathlib import Path

import numpy as np
import tensorflow as tf

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from data.augment import synonym_variants  # noqa: E402
from data.preprocessing import (ENGLISH_PATTERN, build_casing, detokenize,  # noqa: E402
                                pad_sequences, split_pairs, tokenize_text)
from model.attention import BahdanauAttention, LuongAttention  # noqa: E402


def test_tokenize_keeps_apostrophes_and_hyphens():
    assert tokenize_text("Doctor's X-ray is ready.") == ["doctor's", "x-ray", "is", "ready", "."]


def test_detokenize_restores_casing_and_punctuation():
    casing = {"i": "I", "science": "Science"}
    assert detokenize(["i", "missed", "science", "class", "yesterday", "."], casing) == "I missed Science class yesterday."


def test_build_casing_ignores_sentence_start():
    casing = build_casing(["Doctor, please check.", "Please call my doctor.", "I know Amit."])
    assert "doctor" not in casing          # only sentence-initial, so stays lowercase
    assert casing["amit"] == "Amit"


def test_split_is_80_10_10_and_disjoint():
    pairs = [{"gloss": str(i), "text": str(i)} for i in range(100)]
    train, val, test = split_pairs(pairs)
    assert (len(train), len(val), len(test)) == (80, 10, 10)
    assert not ({p["gloss"] for p in train} & {p["gloss"] for p in test})


def test_pad_sequences_truncates_and_pads():
    out = pad_sequences([[5, 6], [1, 2, 3, 4]], 3)
    assert out.tolist() == [[5, 6, 0], [1, 2, 3]]


def test_synonym_swap_keeps_case_and_only_changes_text():
    variants = synonym_variants("DOCTOR TOOTH CHECK PLEASE", "Doctor, please check my tooth.")
    assert variants == [("DOCTOR TOOTH CHECK PLEASE", "Physician, please check my tooth.")]


def test_english_pattern_matches_words_and_punctuation():
    import re
    assert re.findall(ENGLISH_PATTERN, "it's 9 o'clock, ok?") == ["it's", "9", "o'clock", ",", "ok", "?"]


def test_attention_weights_are_distributions_and_ignore_padding():
    tf.random.set_seed(0)
    enc = tf.random.normal((2, 5, 16))
    query = tf.random.normal((2, 8))
    mask = tf.constant([[True, True, True, False, False], [True] * 5])
    for layer in (BahdanauAttention(8), LuongAttention(8)):
        context, weights = layer(query, enc, mask)
        w = weights.numpy()
        assert context.shape == (2, 16)
        assert np.allclose(w.sum(axis=1), 1.0, atol=1e-5)
        assert np.allclose(w[0, 3:], 0.0, atol=1e-6)
