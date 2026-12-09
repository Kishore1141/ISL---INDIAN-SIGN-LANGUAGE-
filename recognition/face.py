"""Face landmarks from video frames, with MediaPipe's short-range face detector and face_landmark model (Apache-2.0).

Each frame: the detector finds the best face box (BlazeFace, 128x128 input), then the landmark model runs on a
192x192 crop around it. Output: (468, 3) landmarks normalized to the frame, or NaN when no face is found.
"""
from pathlib import Path

import cv2
import numpy as np

MODELS = Path(__file__).resolve().parents[1] / "models"
DETECT_MIN = 0.5
LANDMARK_MIN = 0.5
_state = {}


def _interp(name):
    if name not in _state:
        import tensorflow as tf
        it = tf.lite.Interpreter(model_path=str(MODELS / name))
        it.allocate_tensors()
        _state[name] = it
    return _state[name]


def _anchors():
    """SSD anchors for the short-range face detector: 16x16x2 + 3 x (8x8x2) = 896 boxes."""
    if "anchors" not in _state:
        boxes = []
        for fm in (16, 8, 8, 8):
            for y in range(fm):
                for x in range(fm):
                    for _ in range(2):
                        boxes.append(((x + 0.5) / fm, (y + 0.5) / fm))
        _state["anchors"] = np.array(boxes)
    return _state["anchors"]


def _sigmoid(v):
    return 1.0 / (1.0 + np.exp(-v))


def detect(rgb):
    """Best face box in an RGB frame: (x0, y0, w, h) in pixels, or None."""
    it = _interp("face_detection_short_range.tflite")
    inp = it.get_input_details()[0]["index"]
    out = {o["name"]: o["index"] for o in it.get_output_details()}
    small = cv2.resize(rgb, (128, 128)).astype(np.float32) / 127.5 - 1.0
    it.set_tensor(inp, small[None])
    it.invoke()
    reg = it.get_tensor(out["regressors"])[0]
    score = _sigmoid(it.get_tensor(out["classificators"])[0, :, 0])
    best = int(np.argmax(score))
    if score[best] < DETECT_MIN:
        return None
    ax, ay = _anchors()[best]
    cx = reg[best, 0] / 128 + ax
    cy = reg[best, 1] / 128 + ay
    w = reg[best, 2] / 128
    h = reg[best, 3] / 128
    H, W = rgb.shape[:2]
    return (cx - w / 2) * W, (cy - h / 2) * H, w * W, h * H


def landmarks(rgb):
    """(468, 3) face landmarks normalized to the frame, or NaN when no face is found."""
    box = detect(rgb)
    if box is None:
        return np.full((468, 3), np.nan)
    x0, y0, w, h = box
    H, W = rgb.shape[:2]
    side = 1.5 * max(w, h)
    cx, cy = x0 + w / 2, y0 + h / 2
    sx0, sy0 = int(round(cx - side / 2)), int(round(cy - side / 2))
    pad = np.zeros((int(side) + 2, int(side) + 2, 3), dtype=np.uint8)
    crop = _crop_with_padding(rgb, sx0, sy0, int(side) + 2)
    it = _interp("face_landmark.tflite")
    inp = it.get_input_details()[0]["index"]
    out = {o["name"]: o["index"] for o in it.get_output_details()}
    it.set_tensor(inp, (cv2.resize(crop, (192, 192)).astype(np.float32) / 255.0)[None])
    it.invoke()
    presence = float(_sigmoid(it.get_tensor(out["conv2d_31"]).ravel()[0]))
    pts = it.get_tensor(out["conv2d_21"]).reshape(468, 3)
    if presence < LANDMARK_MIN:
        return np.full((468, 3), np.nan)
    result = np.empty((468, 3))
    side = float(int(side) + 2)
    result[:, 0] = (sx0 + pts[:, 0] / 192 * side) / W
    result[:, 1] = (sy0 + pts[:, 1] / 192 * side) / H
    result[:, 2] = pts[:, 2] / 192
    return result


def _crop_with_padding(rgb, x0, y0, side):
    H, W = rgb.shape[:2]
    out = np.zeros((side, side, 3), dtype=rgb.dtype)
    sx0, sy0 = max(x0, 0), max(y0, 0)
    sx1, sy1 = min(x0 + side, W), min(y0 + side, H)
    if sx1 > sx0 and sy1 > sy0:
        out[sy0 - y0:sy1 - y0, sx0 - x0:sx1 - x0] = rgb[sy0:sy1, sx0:sx1]
    return out


def extract_video(path) -> np.ndarray:
    """Face landmarks for every frame of a video: (frames, 468, 3), NaN where no face was found."""
    cap = cv2.VideoCapture(str(path))
    if not cap.isOpened():
        raise ValueError("The video could not be opened. Use MP4 or WebM.")
    frames = []
    try:
        while True:
            ok, bgr = cap.read()
            if not ok:
                break
            frames.append(landmarks(cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)))
    finally:
        cap.release()
    return np.array(frames) if frames else np.empty((0, 468, 3))
