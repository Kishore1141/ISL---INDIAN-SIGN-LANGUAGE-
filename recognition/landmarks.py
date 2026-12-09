"""Hand landmarks from video frames, using MediaPipe's hand_landmark_full model (Apache-2.0).

The palm detector is not available here, so the hand is located by trying crops of several sizes and
positions, keeping the crop where the model reports the highest hand presence. Once a hand is found, the
search starts from its last position, which is much faster. Frames with no confident hand are NaN.
"""
from pathlib import Path

import cv2
import numpy as np

MODEL_PATH = Path(__file__).resolve().parents[1] / "models" / "hand_landmark_full.tflite"
PRESENCE_MIN = 0.5
_state = {}


def _load():
    if "interp" not in _state:
        import tensorflow as tf
        it = tf.lite.Interpreter(model_path=str(MODEL_PATH))
        it.allocate_tensors()
        _state["interp"] = it
        _state["input"] = it.get_input_details()[0]["index"]
        _state["out"] = {o["name"]: o["index"] for o in it.get_output_details()}
    return _state["interp"], _state["input"], _state["out"]


def _infer(crop_rgb):
    it, inp, out = _load()
    it.set_tensor(inp, crop_rgb[None])
    it.invoke()
    presence = float(it.get_tensor(out["Identity_1"]).ravel()[0])
    points = it.get_tensor(out["Identity"]).reshape(21, 3)
    return presence, points


def _crop(bgr, x0, y0, side):
    patch = bgr[y0:y0 + side, x0:x0 + side]
    patch = cv2.cvtColor(cv2.resize(patch, (224, 224)), cv2.COLOR_BGR2RGB)
    return patch.astype(np.float32) / 255.0


def _full_search(H, W):
    short = min(H, W)
    for scale in (0.4, 0.6, 0.8, 1.0):
        side = int(short * scale)
        for gy in np.linspace(0, H - side, 4):
            for gx in np.linspace(0, W - side, 4):
                yield int(gx), int(gy), side


def _near_search(H, W, box):
    x0, y0, side = box
    short = min(H, W)
    for factor in (1.0, 1.25):
        s = min(int(side * factor), short)
        for dy in (-0.15, 0.0, 0.15):
            for dx in (-0.15, 0.0, 0.15):
                cx = x0 + side / 2 + dx * side
                cy = y0 + side / 2 + dy * side
                nx = int(min(max(cx - s / 2, 0), W - s))
                ny = int(min(max(cy - s / 2, 0), H - s))
                yield nx, ny, s


def _best(bgr, candidates):
    best = (-1.0, None, None)
    for box in candidates:
        presence, points = _infer(_crop(bgr, *box))
        if presence > best[0]:
            best = (presence, points, box)
    return best


def _to_frame(points, box, W, H):
    x0, y0, side = box
    out = np.empty((21, 3), dtype=np.float64)
    out[:, 0] = (x0 + points[:, 0] / 224 * side) / W
    out[:, 1] = (y0 + points[:, 1] / 224 * side) / H
    out[:, 2] = points[:, 2] / 224
    return out


def extract_video(path, max_seconds=None) -> np.ndarray:
    """Return (frames, 21, 3) normalized landmarks, NaN where no hand was found.

    max_seconds limits the analysis to the start of the video (uploads use 5 seconds)."""
    cap = cv2.VideoCapture(str(path))
    if not cap.isOpened():
        raise ValueError("The video could not be opened. Use MP4 or WebM.")
    limit = int(max_seconds * (cap.get(cv2.CAP_PROP_FPS) or 25)) if max_seconds else None
    frames, box = [], None
    try:
        while True:
            if limit is not None and len(frames) >= limit:
                break
            ok, bgr = cap.read()
            if not ok:
                break
            H, W = bgr.shape[:2]
            found = (-1.0, None, None)
            if box is not None:
                found = _best(bgr, _near_search(H, W, box))
            if found[0] < PRESENCE_MIN:
                found = _best(bgr, _full_search(H, W))
            if found[0] >= PRESENCE_MIN:
                box = found[2]
                frames.append(_to_frame(found[1], found[2], W, H))
            else:
                box = None
                frames.append(np.full((21, 3), np.nan))
    finally:
        cap.release()
    return np.array(frames) if frames else np.empty((0, 21, 3))


def from_payload(landmarks) -> np.ndarray:
    """Convert the browser's landmark list (None or 21 points per frame) to an array."""
    out = []
    for frame in landmarks:
        if frame is None:
            out.append(np.full((21, 3), np.nan))
        else:
            pts = np.asarray(frame, dtype=np.float64)
            if pts.shape != (21, 3):
                raise ValueError("Each frame needs 21 landmarks with x, y and z.")
            out.append(pts)
    return np.array(out) if out else np.empty((0, 21, 3))
