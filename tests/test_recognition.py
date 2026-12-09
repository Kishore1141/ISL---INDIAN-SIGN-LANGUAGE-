"""Tests for the sign recognition helpers. They use synthetic landmarks, so they do not need the model."""
import sys
from pathlib import Path

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from recognition import features as F  # noqa: E402
from recognition.landmarks import from_payload  # noqa: E402


def hand(t, scale=1.0, shift=0.0):
    """A synthetic 21-point hand that moves over time t in [0, 1]."""
    base = np.zeros((21, 3))
    base[:, 0] = np.linspace(0, 0.5, 21) + 0.1 * np.sin(np.arange(21) + 4 * t)
    base[:, 1] = np.linspace(0, 0.8, 21) * (1 + 0.2 * np.cos(3 * t))
    return base * scale + shift


def sequence(n=30, **kw):
    return np.array([hand(t, **kw) for t in np.linspace(0, 1, n)])


def test_features_have_fixed_shape():
    feat = F.features(sequence(30))
    assert feat.shape == (F.LENGTH, 42)


def test_features_ignore_position_and_scale():
    a = F.features(sequence(30))
    b = F.features(sequence(30, scale=2.5, shift=0.3))
    assert np.allclose(a, b, atol=1e-6)


def test_features_fill_short_gaps_and_reject_empty():
    seq = sequence(30)
    seq[10:12] = np.nan
    assert F.features(seq) is not None
    assert F.features(np.full((30, 21, 3), np.nan)) is None
    assert F.features(np.empty((0, 21, 3))) is None


def test_dtw_is_zero_for_identical_sequences():
    feat = F.features(sequence(30))
    assert F.dtw(feat, feat) == pytest.approx(0.0)


def test_classify_returns_nearest_gloss_and_rejects_far_inputs():
    a = F.features(sequence(30))
    b = F.features(np.array([hand(t) * [1, -1, 1] for t in np.linspace(0, 1, 30)]))
    templates = [{"gloss": "AAA", "features": a}, {"gloss": "BBB", "features": b}]
    gloss, dist, _ = F.classify(a, templates, reject_above=1.0)
    assert gloss == "AAA" and dist == pytest.approx(0.0)
    gloss, _, _ = F.classify(a, templates, reject_above=-1.0)
    assert gloss is None


def test_from_payload_accepts_none_frames_and_rejects_bad_shape():
    frames = [None, sequence(1)[0].tolist()]
    seq = from_payload(frames)
    assert seq.shape == (2, 21, 3) and np.isnan(seq[0]).all()
    with pytest.raises(ValueError):
        from_payload([[[0.1, 0.2, 0.3]] * 5])
