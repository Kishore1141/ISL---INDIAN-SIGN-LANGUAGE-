"""Central configuration for ISL-Voice.

Change values here instead of in the code. Every script and the Flask app read from this file.
"""
from pathlib import Path

ROOT = Path(__file__).resolve().parent

# ----- data -----
DATA_CSV = ROOT / "data" / "isl_gloss_text.csv"       # columns: gloss,text
SPLIT_DIR = ROOT / "data" / "splits"                   # train/val/test CSVs written by preprocessing
ARTIFACT_DIR = ROOT / "model" / "artifacts"            # weights, tokenizers, history
RESULTS_DIR = ROOT / "results"                         # bleu_report.json, attention plots
CACHE_DIR = ROOT / "cache" / "audio"                   # TTS audio cache

RANDOM_SEED = 42
SPLIT = (0.8, 0.1, 0.1)                                # train / val / test
AUGMENT = True                                         # synonym swaps and gloss word dropout on train only
WORD_DROPOUT_PROB = 0.10                               # chance to drop one non-essential gloss token

# ----- model -----
ATTENTION = "bahdanau"            # "bahdanau" (additive) or "luong" (multiplicative, "general" score)
EMBED_DIM = 64
HIDDEN_DIM = 128                  # encoder BiGRU uses HIDDEN_DIM per direction
DROPOUT = 0.2
MAX_TARGET_LEN = 30               # tokens, including <start> and <end>
BEAM_WIDTH = 3                    # used by /translate and evaluate.py beam decoding

# ----- training -----
BATCH_SIZE = 32
EPOCHS = 300
LEARNING_RATE = 1e-3
EARLY_STOPPING_PATIENCE = 15
CLIP_NORM = 5.0

# ----- TTS -----
TTS_DEFAULT_LANG = "en"
TTS_LANGUAGES = {                 # label shown in the UI -> (gTTS lang, gTTS tld)
    "English (US)": ("en", "com"),
    "English (India)": ("en", "co.in"),
    "English (UK)": ("en", "co.uk"),
}

# ----- app -----
HOST = "127.0.0.1"
PORT = 5000

# ----- web app (React frontend and history database) -----
FRONTEND_DIST = ROOT / "frontend" / "dist"       # output of `npm run build`
HISTORY_DB = ROOT / "data" / "history.db"        # SQLite file for saved translations
LANGUAGES_AVAILABLE = ["en"]                     # only English has translation and speech in this build
MAX_UPLOAD_MB = 50
MAX_LANDMARK_FRAMES = 90

ANALYSIS_SECONDS = 5      # an uploaded video is analysed from its first 5 seconds
