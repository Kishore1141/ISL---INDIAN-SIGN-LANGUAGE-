"""ISL-Voice Flask app: REST API, history database, and the React frontend.

Run:  python3 app.py   then open http://127.0.0.1:5000

REST API (JSON)
  GET    /api/health                 status of the model and engines
  POST   /api/translate              {gloss, decoding?, beam_width?, attention?}
  POST   /api/recognize              landmark sequence (JSON) or video upload (multipart)
  POST   /api/speech                 {text, voice?}  -> {url}
  GET    /api/vocab                  known gloss tokens
  GET    /api/metrics                BLEU scores and model info
  GET    /api/history                ?q=&from=&to=&language=&limit=
  POST   /api/history                save one translation
  DELETE /api/history/<id>           delete one translation
  DELETE /api/history                delete all translations
  GET    /api/history/export         ?format=json|csv

Older endpoints (/translate, /speak, /vocab, /metrics) still work, for the classic page at /classic.
The React build is served at / when frontend/dist exists.
"""
import difflib
import json
import logging
from pathlib import Path

from flask import Flask, Response, abort, jsonify, render_template, request, send_from_directory

import config
import db
import tts
from data.preprocessing import detokenize, tokenize_gloss

log = logging.getLogger("isl_voice")
ROOT = Path(__file__).resolve().parent
MAX_GLOSS_TOKENS = 12
MAX_TEXT_CHARS = 300

app = Flask(__name__, static_folder="static", template_folder="templates")
app.config["MAX_CONTENT_LENGTH"] = config.MAX_UPLOAD_MB * 1024 * 1024

# ----- load the trained translation model once at startup -----
STATE = {"ready": False, "error": None}
try:
    from model.seq2seq import beam_search_decode, greedy_decode, load_trained
    MODEL, SRC_VOCAB, TGT_VOCAB, MODEL_CFG = load_trained(config.ARTIFACT_DIR)
    CASING = json.loads((config.ARTIFACT_DIR / "casing.json").read_text(encoding="utf-8"))
    STATE["ready"] = True
except Exception as exc:                               # model not trained yet
    MODEL = SRC_VOCAB = TGT_VOCAB = MODEL_CFG = CASING = None
    STATE["error"] = f"Model not loaded ({exc}). Run: python3 data/preprocessing.py && python3 model/train.py"
    log.warning(STATE["error"])

VOCAB = sorted(SRC_VOCAB.itos[4:]) if STATE["ready"] else []

# Sign recognition: hand landmarks -> DTW match against the training clips (recognition/train.py).
# Experimental: the templates come from a few clips per sign, so check recognition/artifacts reports first.
TEMPLATES_PATH = ROOT / "recognition" / "artifacts" / "templates.json"
TEMPLATES = json.loads(TEMPLATES_PATH.read_text(encoding="utf-8")) if TEMPLATES_PATH.exists() else None
if TEMPLATES is not None and not TEMPLATES.get("templates"):
    TEMPLATES = None  # no clips filed yet: report not trained


def recognize_sequence(payload):
    """Return (result dict, status). The result has glosses, or an error message."""
    if TEMPLATES is None:
        return None, 503
    import recognition.features as recog_features
    import recognition.landmarks as recog_landmarks
    if "video_path" in payload:
        seq = recog_landmarks.extract_video(payload["video_path"], max_seconds=config.ANALYSIS_SECONDS)
    else:
        seq = recog_landmarks.from_payload(payload["landmarks"])
    feat = recog_features.features(seq)
    if feat is None:
        return {"error": "No hand was clearly visible in enough frames. Keep the hand in view and try again.",
                "status": "no_hand"}, 422
    gloss, distance, _ = recog_features.classify(feat, TEMPLATES["templates"], TEMPLATES["reject_above"])
    if gloss is None:
        return {"error": "This sign does not match any trained sign closely enough.",
                "status": "low_confidence"}, 422
    return {"glosses": [gloss], "distance": round(distance, 4), "experimental": True}, 200


try:
    db.init_db()
except Exception as exc:                               # keep the app usable if the DB cannot be created
    log.error("History database unavailable: %s", exc)


def _error(message: str, status: int = 400, **extra):
    return jsonify({"error": message, **extra}), status


def _translate_payload(data: dict):
    """Shared validation and decoding for /translate and /api/translate. Returns (response dict, status)."""
    if not STATE["ready"]:
        return {"error": STATE["error"]}, 503
    gloss = str(data.get("gloss", "")).strip()
    if not gloss:
        return {"error": "Enter at least one gloss, for example ME SCHOOL GO."}, 400
    tokens = tokenize_gloss(gloss)
    if len(tokens) > MAX_GLOSS_TOKENS:
        return {"error": f"Please use at most {MAX_GLOSS_TOKENS} glosses per sentence."}, 400

    want_attention = bool(data.get("attention", False))
    decoding = "greedy" if want_attention else str(data.get("decoding", "beam")).lower()
    if decoding not in ("beam", "greedy"):
        return {"error": "decoding must be 'beam' or 'greedy'."}, 400
    try:
        beam_width = max(1, min(8, int(data.get("beam_width", config.BEAM_WIDTH))))
    except (TypeError, ValueError):
        return {"error": "beam_width must be a whole number."}, 400

    # Unknown glosses are kept (they become <unk>) but reported, with close matches.
    oov = [t for t in tokens if t not in SRC_VOCAB.stoi]
    suggestions = {t: difflib.get_close_matches(t, VOCAB, n=3, cutoff=0.6) for t in oov}
    src_ids = SRC_VOCAB.encode(tokens) or [1]
    max_len = MODEL_CFG["max_tgt"] - 1

    attention = None
    if decoding == "greedy":
        ids, weights = greedy_decode(MODEL, src_ids, max_len)
        if want_attention:
            attention = {
                "source": tokens,
                "target": TGT_VOCAB.decode(ids),
                "weights": [[round(float(x), 4) for x in row[: len(tokens)]] for row in weights[: len(ids)]],
            }
    else:
        ids = beam_search_decode(MODEL, src_ids, beam_width, max_len)

    return {
        "sentence": detokenize(TGT_VOCAB.decode(ids), CASING),
        "tokens": tokens,
        "oov": oov,
        "suggestions": suggestions,
        "decoding": decoding,
        "beam_width": beam_width if decoding == "beam" else 1,
        "attention": attention,
    }, 200


def _speech_request(data: dict):
    """Validate and synthesize speech. Returns (response dict, status)."""
    text = str(data.get("text", "")).strip()
    if not text:
        return {"error": "Nothing to speak yet."}, 400
    if len(text) > MAX_TEXT_CHARS:
        return {"error": "Text is too long to speak in one go."}, 400
    voice = data.get("voice", config.TTS_DEFAULT_LANG)
    lang, tld = "en", "com"
    if voice in config.TTS_LANGUAGES:
        lang, tld = config.TTS_LANGUAGES[voice]
    elif voice not in ("en", None, ""):
        return {"error": "Unknown voice. Choose one of the listed voices."}, 400
    try:
        path = tts.speak(text, lang=lang, tld=tld)
    except ValueError as exc:
        return {"error": str(exc)}, 400
    except RuntimeError as exc:
        return {"error": str(exc)}, 503
    return {"url": f"/audio/{tts.cache_file_name(path)}"}, 200


# ----- pages -----

@app.get("/classic")
def classic():
    return render_template("index.html", tagline="Giving sign language a voice.",
                           voices=list(config.TTS_LANGUAGES.keys()), ready=STATE["ready"],
                           load_error=STATE["error"])


@app.get("/")
def index():
    dist_index = config.FRONTEND_DIST / "index.html"
    if dist_index.exists():
        return send_from_directory(config.FRONTEND_DIST, "index.html")
    return classic()


@app.get("/assets/<path:filename>")
def frontend_assets(filename):
    assets = config.FRONTEND_DIST / "assets"
    if not assets.exists():
        abort(404)
    return send_from_directory(assets, filename)


@app.get("/audio/<path:filename>")
def audio(filename):
    return send_from_directory(config.CACHE_DIR, filename)


# ----- API -----

@app.get("/api/health")
def health():
    return jsonify({
        "status": "ok",
        "model_loaded": STATE["ready"],
        "model_error": STATE["error"],
        "recognition": "experimental" if TEMPLATES else "not_trained",
        "speech": {"primary": "gTTS (internet)", "fallback": "pyttsx3 (offline, needs a system voice)"},
        "languages_available": config.LANGUAGES_AVAILABLE,
        "frontend_built": (config.FRONTEND_DIST / "index.html").exists(),
    })


@app.post("/api/translate")
@app.post("/translate")
def translate():
    body, status = _translate_payload(request.get_json(silent=True) or {})
    return jsonify(body), status


@app.post("/api/recognize")
def recognize():
    if request.files.get("video"):
        video = request.files["video"]
        if not (video.mimetype or "").startswith("video/"):
            return _error("Upload a video file (for example MP4 or WebM).", 400)
        if TEMPLATES is None:
            return _not_trained()
        import tempfile
        suffix = Path(video.filename or "upload.mp4").suffix or ".mp4"
        with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as tmp:
            video.save(tmp)
            tmp_path = tmp.name
        try:
            result, status = recognize_sequence({"video_path": tmp_path})
        except ValueError as exc:
            return _error(str(exc), 400)
        finally:
            Path(tmp_path).unlink(missing_ok=True)
        return jsonify(result), status
    else:
        data = request.get_json(silent=True) or {}
        frames = data.get("landmarks")
        if not isinstance(frames, list) or not frames:
            return _error("Send a landmark sequence (landmarks: list of frames) or upload a video.", 400)
        if len(frames) > config.MAX_LANDMARK_FRAMES:
            return _error(f"At most {config.MAX_LANDMARK_FRAMES} frames per capture.", 400)
        payload = {"landmarks": frames}
        import recognition.landmarks as recog_landmarks
        try:
            recog_landmarks.from_payload(frames)  # check the shape before the trained check
        except ValueError as exc:
            return _error(str(exc), 400)

    if TEMPLATES is None:
        return _not_trained()
    try:
        result, status = recognize_sequence(payload)
    except ValueError as exc:
        return _error(str(exc), 400)
    return jsonify(result), status


def _not_trained():
    return jsonify({
        "error": "Sign recognition is not available yet. The recognition model has not been trained. "
                 "Type the glosses to translate them now.",
        "status": "not_trained",
    }), 503


@app.post("/api/speech")
@app.post("/speak")
def speak():
    body, status = _speech_request(request.get_json(silent=True) or {})
    return jsonify(body), status


@app.get("/api/vocab")
@app.get("/vocab")
def vocab():
    return jsonify(VOCAB)


@app.get("/api/metrics")
@app.get("/metrics")
def metrics():
    path = config.RESULTS_DIR / "bleu_report.json"
    if not path.exists():
        return _error("No evaluation results yet. Run: python3 model/evaluate.py", 404)
    summary = {k: v for k, v in json.loads(path.read_text(encoding="utf-8")).items() if k != "sentences"}
    comparison = config.RESULTS_DIR / "attention_comparison.json"
    if comparison.exists():
        summary["attention_comparison"] = json.loads(comparison.read_text(encoding="utf-8"))
    return jsonify(summary)


@app.get("/api/clip/<path:file>")
def clip(file):
    """Stream one filed training clip so the website can play it."""
    if not file.lower().endswith((".mp4", ".webm", ".mov")):
        abort(404)
    return send_from_directory(ROOT / "data" / "videos", file, conditional=True)


@app.get("/api/videos")
def videos():
    """Training clips filed under data/videos, counted per gloss from manifest.csv."""
    import csv
    manifest = ROOT / "data" / "videos" / "manifest.csv"
    by = {}
    if manifest.exists():
        with manifest.open(encoding="utf-8", newline="") as f:
            for row in csv.DictReader(f):
                if row["status"] != "filed":
                    continue
                g = by.setdefault(row["gloss"], {"gloss": row["gloss"], "english": row["english"], "clips": 0, "files": []})
                g["clips"] += 1
                g["files"].append(row["file"])
    glosses = sorted(by.values(), key=lambda x: x["gloss"])
    return jsonify({"glosses": glosses, "total": sum(g["clips"] for g in glosses)})


@app.get("/api/history")
def history_list():
    args = request.args
    try:
        items = db.list_items(q=args.get("q", "").strip(), date_from=args.get("from", ""),
                              date_to=args.get("to", ""), language=args.get("language", ""),
                              limit=args.get("limit", 200))
    except ValueError:
        return _error("limit must be a whole number.", 400)
    return jsonify({"items": items})


@app.post("/api/history")
def history_add():
    data = request.get_json(silent=True) or {}
    gloss = str(data.get("gloss", "")).strip()
    sentence = str(data.get("sentence", "")).strip()
    language = str(data.get("language", "en"))
    if not gloss or not sentence:
        return _error("A gloss and a sentence are both required.", 400)
    if len(gloss) > 300 or len(sentence) > 600:
        return _error("The gloss or sentence is too long.", 400)
    if language not in config.LANGUAGES_AVAILABLE:
        return _error("That output language is not available yet.", 400)
    decoding = data.get("decoding", "beam")
    if decoding not in ("beam", "greedy"):
        decoding = "beam"
    item = db.insert({
        "gloss": gloss,
        "sentence": sentence,
        "tokens": [str(t) for t in (data.get("tokens") or tokenize_gloss(gloss))][:MAX_GLOSS_TOKENS * 2],
        "oov": [str(t) for t in (data.get("oov") or [])][:MAX_GLOSS_TOKENS * 2],
        "language": language,
        "decoding": decoding,
    })
    return jsonify(item), 201


@app.delete("/api/history/<int:item_id>")
def history_delete(item_id):
    if not db.delete(item_id):
        return _error("That translation does not exist.", 404)
    return jsonify({"deleted": item_id})


@app.delete("/api/history")
def history_clear():
    return jsonify({"deleted": db.clear()})


@app.get("/api/history/export")
def history_export():
    fmt = request.args.get("format", "json").lower()
    if fmt not in ("json", "csv"):
        return _error("format must be json or csv.", 400)
    text, mime = db.export(fmt)
    return Response(text, mimetype=mime, headers={
        "Content-Disposition": f"attachment; filename=isl-voice-history.{fmt}",
    })


# ----- single-page app fallback (must stay last) -----

@app.get("/<path:path>")
def spa(path):
    if path.startswith(("api/", "audio/", "static/", "assets/")):
        abort(404)
    dist_index = config.FRONTEND_DIST / "index.html"
    if dist_index.exists():
        return send_from_directory(config.FRONTEND_DIST, "index.html")
    abort(404)


if __name__ == "__main__":
    app.run(host=config.HOST, port=config.PORT, debug=False)
