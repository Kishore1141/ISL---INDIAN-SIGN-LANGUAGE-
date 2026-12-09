"""Analyse every filed clip: hand presence, face presence, facial expression and hand-to-mouth distance.

Run from the project folder:
    python3 recognition/analyze.py

Hand landmarks come from data/videos/landmarks (made by recognition/train.py). Face landmarks are extracted
here and cached in data/videos/face. Per-clip series go to data/videos/analysis/*.json and a summary table to
results/video_analysis.json. These are measurements, not sign labels.
"""
import csv
import json
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from recognition import expressions as E  # noqa: E402
from recognition import face as FACE  # noqa: E402
from recognition.landmarks import extract_video as extract_hands  # noqa: E402

VIDEOS = ROOT / "data" / "videos"


def main():
    rows = [r for r in csv.DictReader((VIDEOS / "manifest.csv").open(encoding="utf-8")) if r["status"] == "filed"]
    (VIDEOS / "face").mkdir(parents=True, exist_ok=True)
    (VIDEOS / "analysis").mkdir(parents=True, exist_ok=True)
    summaries = []
    for r in rows:
        stem = Path(r["file"]).stem
        video = VIDEOS / r["file"]
        hands_cache = VIDEOS / "landmarks" / f"{stem}.npy"
        if hands_cache.exists():
            hands = np.load(hands_cache)
        else:
            hands = extract_hands(video)
            hands_cache.parent.mkdir(parents=True, exist_ok=True)
            np.save(hands_cache, hands)
        face_cache = VIDEOS / "face" / f"{stem}.npy"
        if face_cache.exists():
            face = np.load(face_cache)
        else:
            print("face:", r["file"], flush=True)
            face = FACE.extract_video(video)
            np.save(face_cache, face)
        n = min(len(face), len(hands))
        face, hands = face[:n], hands[:n]
        series = E.per_frame(face, hands)
        face_ok = int((~np.isnan(face).any(axis=(1, 2))).sum())
        hand_ok = int((~np.isnan(hands).any(axis=(1, 2))).sum())
        summ = E.summary(series, face_ok, hand_ok, n)
        summaries.append({"file": r["file"], "gloss": r["gloss"], **summ})
        serial = {k: [None if np.isnan(x) else round(float(x), 4) for x in v] for k, v in series.items()}
        (VIDEOS / "analysis" / f"{stem}.json").write_text(json.dumps({"file": r["file"], "gloss": r["gloss"],
                                                                      "series": serial}), encoding="utf-8")
        print(f"{r['file']}: face {face_ok}/{n}, hand {hand_ok}/{n}, mouth open mean {summ['mouth_open']['mean'] if summ['mouth_open'] else None}")
    RESULTS = ROOT / "results"
    RESULTS.mkdir(parents=True, exist_ok=True)
    (RESULTS / "video_analysis.json").write_text(json.dumps({
        "note": "Measurements from each clip, not sign labels. Distances are divided by face height. "
                "Face landmarks are from a side-profile-friendly detector; profile views carry less expression detail.",
        "clips": summaries}, indent=1, ensure_ascii=False), encoding="utf-8")


if __name__ == "__main__":
    main()
