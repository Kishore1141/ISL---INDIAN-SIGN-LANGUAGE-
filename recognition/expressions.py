"""Facial expression and hand-to-face measurements from landmarks.

All distances are divided by the face height (forehead to chin) so they do not depend on how close the
signer is to the camera. Landmark indices are from MediaPipe's 468-point face mesh.
"""
import numpy as np

FOREHEAD, CHIN = 10, 152
UPPER_LIP_IN, LOWER_LIP_IN = 13, 14
MOUTH_L, MOUTH_R = 61, 291
BROW_L, BROW_R = 105, 334
EYE_TOP_L, EYE_TOP_R = 159, 386
EYE_BOTTOM_L, EYE_BOTTOM_R = 145, 374
NOSE_TIP = 1


def _dist(a, b):
    return np.linalg.norm(a[..., :2] - b[..., :2], axis=-1)


def per_frame(face: np.ndarray, hands: np.ndarray) -> dict:
    """face: (T, 468, 3), hands: (T, 21, 3). Returns per-frame series with NaN where not measurable."""
    T = len(face)
    scale = _dist(face[:, FOREHEAD], face[:, CHIN])                 # face height
    with np.errstate(invalid="ignore", divide="ignore"):
        mouth_open = _dist(face[:, UPPER_LIP_IN], face[:, LOWER_LIP_IN]) / scale
        mouth_width = _dist(face[:, MOUTH_L], face[:, MOUTH_R]) / scale
        brow_height = ((face[:, EYE_TOP_L, 1] - face[:, BROW_L, 1]) + (face[:, EYE_TOP_R, 1] - face[:, BROW_R, 1])) / 2 / scale
        eye_open = ((_dist(face[:, EYE_TOP_L], face[:, EYE_BOTTOM_L]) + _dist(face[:, EYE_TOP_R], face[:, EYE_BOTTOM_R])) / 2) / scale
        # hand closest to the mouth centre, for each frame
        mouth_centre = (face[:, UPPER_LIP_IN] + face[:, LOWER_LIP_IN]) / 2
        hand_to_mouth = np.full(T, np.nan)
        for t in range(T):
            h = hands[t]
            if np.isnan(h).any() or np.isnan(mouth_centre[t]).any() or np.isnan(scale[t]):
                continue
            hand_to_mouth[t] = np.min(_dist(h, mouth_centre[t][None, :])) / scale[t]
    return {"mouth_open": mouth_open, "mouth_width": mouth_width, "brow_height": brow_height,
            "eye_open": eye_open, "hand_to_mouth": hand_to_mouth}


def summary(series: dict, face_frames: int, hand_frames: int, total: int) -> dict:
    out = {"frames": total, "face_frames": face_frames, "hand_frames": hand_frames}
    for name, values in series.items():
        ok = values[~np.isnan(values)]
        if ok.size:
            out[name] = {"mean": round(float(ok.mean()), 4), "p10": round(float(np.percentile(ok, 10)), 4),
                         "p90": round(float(np.percentile(ok, 90)), 4)}
        else:
            out[name] = None
    return out
