"""Build recognition templates from the filed training clips and report leave-one-clip-out results.

Run from the project folder:
    python3 recognition/train.py

It reads data/videos/manifest.csv, extracts hand landmarks (cached in data/videos/landmarks), writes
recognition/artifacts/templates.json and results/recognition_report.json.
With only a few clips per sign, these numbers are a rough check, not a measure of accuracy in use.
"""
import csv
import json
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from recognition import features as F  # noqa: E402
from recognition.landmarks import extract_video  # noqa: E402

VIDEOS = ROOT / "data" / "videos"
CACHE = VIDEOS / "landmarks"
ARTIFACTS = ROOT / "recognition" / "artifacts"
RESULTS = ROOT / "results"


def load_clips():
    rows = list(csv.DictReader((VIDEOS / "manifest.csv").open(encoding="utf-8")))
    clips = []
    for r in rows:
        if r["status"] != "filed":
            continue
        video = VIDEOS / r["file"]
        cache = CACHE / (Path(r["file"]).stem + ".npy")
        if cache.exists():
            seq = np.load(cache)
        else:
            print("extracting", r["file"], flush=True)
            seq = extract_video(video)
            CACHE.mkdir(parents=True, exist_ok=True)
            np.save(cache, seq)
        feat = F.features(seq)
        hand_frames = int((~np.isnan(seq).any(axis=(1, 2))).sum()) if len(seq) else 0
        clips.append({"file": r["file"], "gloss": r["gloss"], "frames": len(seq),
                      "hand_frames": hand_frames, "features": feat})
    return clips


def main():
    clips = load_clips()
    usable = [c for c in clips if c["features"] is not None]
    skipped = [c["file"] for c in clips if c["features"] is None]
    print(f"{len(usable)} clips usable, {len(skipped)} skipped (no hand found): {skipped}")

    # Distance from each clip to its nearest other clip; the rejection threshold is set from these.
    nn = []
    for i, c in enumerate(usable):
        d = [F.dtw(c["features"], o["features"]) for j, o in enumerate(usable) if j != i]
        nn.append(min(d) if d else 0.0)
    reject_above = round(1.5 * max(nn), 4) if nn else 0.0

    # Leave one clip out: train on the rest, recognize the held-out clip.
    loo = []
    for i, c in enumerate(usable):
        rest = [o for j, o in enumerate(usable) if j != i]
        if not any(o["gloss"] == c["gloss"] for o in rest):
            loo.append({"file": c["file"], "gloss": c["gloss"], "predicted": None,
                        "note": "only clip for this sign, so it cannot be recognized from the others"})
            continue
        pred, dist, rival = F.classify(c["features"], [{"gloss": o["gloss"], "features": o["features"]} for o in rest], float("inf"))
        loo.append({"file": c["file"], "gloss": c["gloss"], "predicted": pred,
                    "distance": round(dist, 4), "runner_up_distance": round(rival, 4),
                    "correct": pred == c["gloss"]})
    evaluable = [r for r in loo if "correct" in r]
    correct = sum(r["correct"] for r in evaluable)

    ARTIFACTS.mkdir(parents=True, exist_ok=True)
    templates = [{"file": c["file"], "gloss": c["gloss"], "features": c["features"].round(5).tolist()} for c in usable]
    (ARTIFACTS / "templates.json").write_text(json.dumps({"reject_above": reject_above, "length": F.LENGTH,
                                                          "templates": templates}), encoding="utf-8")
    report = {
        "clips_total": len(clips), "clips_usable": len(usable), "skipped": skipped,
        "glosses": sorted({c["gloss"] for c in usable}),
        "leave_one_out": {"evaluable": len(evaluable), "correct": correct,
                          "accuracy_pct": round(100 * correct / len(evaluable), 1) if evaluable else None},
        "reject_above": reject_above,
        "per_clip": loo,
        "note": "Few clips per sign. These numbers are a rough check on the pipeline, not accuracy in use.",
    }
    RESULTS.mkdir(parents=True, exist_ok=True)
    (RESULTS / "recognition_report.json").write_text(json.dumps(report, indent=1, ensure_ascii=False), encoding="utf-8")
    print(f"leave-one-clip-out: {correct}/{len(evaluable)} correct; reject above {reject_above}")
    for r in loo:
        print(" ", r["file"], "->", r.get("predicted"), "(true", r["gloss"] + ")", r.get("distance", r.get("note")))


if __name__ == "__main__":
    main()
