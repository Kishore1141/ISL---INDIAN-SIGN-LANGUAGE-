"""Copy the recognizer templates and the filed-clip list into the React app's engine folder.

Run after recognition/train.py, then rebuild the frontend:
    python3 recognition/export_site_data.py
"""
import csv
import json
import shutil
from collections import OrderedDict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
rows = [r for r in csv.DictReader((ROOT / "data/videos/manifest.csv").open(encoding="utf-8")) if r["status"] == "filed"]
by = OrderedDict()
for r in rows:
    g = by.setdefault(r["gloss"], {"gloss": r["gloss"], "english": r["english"], "clips": 0, "files": []})
    g["clips"] += 1
    g["files"].append(r["file"])
out = {"glosses": sorted(by.values(), key=lambda x: x["gloss"]), "total": len(rows)}
(ROOT / "frontend/src/engine/videos.json").write_text(json.dumps(out, indent=2, ensure_ascii=False), encoding="utf-8")
shutil.copy(ROOT / "recognition/artifacts/templates.json", ROOT / "frontend/src/engine/templates.json")
print(f"{len(rows)} clips, {len(by)} signs written to frontend/src/engine")
