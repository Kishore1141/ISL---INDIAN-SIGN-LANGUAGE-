# ISL-Voice: Indian Sign Language glosses to English speech

Giving sign language a voice.

ISL-Voice turns a sequence of recognized Indian Sign Language (ISL) glosses, for example `TOMORROW ME LUDHIANA GO`,
into a grammatical English sentence with a seq2seq model that uses attention, and then speaks it aloud.
It runs on a normal laptop CPU.

```
Gloss sequence -> Seq2Seq (Bahdanau attention) -> English sentence -> Text-to-speech -> Audio playback
```

Sign recognition from video is **experimental**: it matches a sign against your filed training clips and its
accuracy is not measured yet (see "Honest status"). The text translator is the trained, tested part.

---

## Quick start in VS Code

Needs Python 3.10 to 3.12 and Node.js 18 or newer. Open the project folder in VS Code (`File > Open Folder`), then open the
built-in terminal (`Ctrl+` backtick).

**Windows (PowerShell or Command Prompt)**
```
setup.bat        :: one time: venv, Python packages, web app build
run.bat          :: start the server, then open http://127.0.0.1:5000
```

**macOS or Linux**
```
bash setup.sh    # one time
bash run.sh      # then open http://127.0.0.1:5000
```

**Or use VS Code tasks:** `Ctrl+Shift+P`, `Tasks: Run Task`, then run in order
`1. Setup Python`, `2. Setup web app`, `3. Run server`. Other tasks: `Run tests`,
`Retrain sign recognizer`, and the hot-reload dev server. `F5` starts the Flask server in the debugger.

**The same steps by hand (Windows)**
```
py -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
cd frontend
npm install
npm run build
cd ..
python app.py
```

The trained text model is already in `model/artifacts`, so nothing needs training to run the app. To retrain it:
`python data/preprocessing.py`, `python model/train.py`, `python model/evaluate.py`.

**After you add sign clips** (files in `data/videos/<SIGN>/` and rows in `data/videos/manifest.csv`):
```
python recognition/train.py          # extracts hand landmarks and builds the templates
python recognition/export_site_data.py   # copies templates and the clip list into the web app
cd frontend && npm run build         # rebuild the web app
```

**One-file build** (an `.html` you can open without a server, with the text model, recognizer and clips inside):
```
cd frontend
npm run build:standalone
```
It writes `isl-voice-standalone.html` in the project folder (about 11 MB).

### Using the website

- **Text Translation:** type glosses, get an English sentence, see the attention heatmap.
- **Video Translation:** upload a video, drag one anywhere onto the screen, or use the camera. The first 5 seconds are
  analysed with a live progress panel and the result is shown as English. A file named like `isl-word-act.mp4` is answered from its
  name and tagged "From file name".
- **Teach the site:** if the answer is wrong, choose the right sign and save it, or teach many clips from video files. Lessons are
  stored in the browser.
- **Training clips:** click any sign to watch its clip. The 3D hand on the landing page can be dragged, and there are five colour themes.


---

## Architecture

```
          gloss tokens  e.g. [TOMORROW, ME, LUDHIANA, GO]
                 |
           +-----v------+
           | Embedding  |  (64 dims)
           +-----+------+
                 |
           +-----v---------------+
           | Bidirectional GRU   |  encoder: 128 per direction
           +-----+---------------+
                 |  encoder states s_1 .. s_T   (2 x 128 each)
                 |  + final states -> initial decoder state
                 v
  +------------------------------------------------------------+
  | Decoder, one English word per step                          |
  |                                                            |
  |   attention(h, s_1..s_T) -> weights a_1..a_T  -> context c |
  |   GRU( [embedding(previous word); c], h ) -> h'            |
  |   Dense(tanh)( [h'; c] ) -> Dense(softmax over vocabulary)  |
  +------------------------------------------------------------+
                 |
   beam search (width 3) or greedy  ->  <start> ... <end>
                 |
   detokenize + restore casing ("ECG", "Science", "I")
                 |
   tts.speak(): gTTS (mp3)  ->  pyttsx3 offline fallback (wav)  ->  cache by SHA-256
```

Attention is switchable with `ATTENTION` in `config.py`:

| Option | Score | Where it sits in the decoder step |
|---|---|---|
| `bahdanau` (default) | `v^T tanh(W1 s_j + W2 h)` | attention uses the previous state, before the RNN step |
| `luong` | `h'^T W s_j` (general) | the RNN runs first, then attention uses the new state |

---

## Project layout

```
isl-voice/
  app.py                 Flask app and API endpoints
  tts.py                 speak(text, lang) with gTTS, pyttsx3 fallback and an audio cache
  config.py              all settings (attention type, sizes, beam width, TTS voices)
  requirements.txt
  README.md
  data/
    isl_gloss_text.csv   1,000 gloss,text pairs (team dataset: daily, medical, college)
    preprocessing.py     cleaning, tokenization, 80/10/10 split, vocabularies, padding
    augment.py           synonym swaps and gloss word dropout (training split only)
    splits/              train.csv (augmented), val.csv, test.csv
  model/
    attention.py         Bahdanau and Luong attention, with the viva explanation
    seq2seq.py           encoder, decoder, greedy and beam search, load helpers
    train.py             teacher forcing, masked loss, Adam, early stopping, checkpoints
    evaluate.py          sacreBLEU (corpus and sentence), table, attention heatmaps
    artifacts/           weights, vocabularies, casing map, model_config.json
  static/                style.css, app.js (autocomplete, chips, heatmap, history, dark mode)
  templates/index.html   single-page UI
  results/
    bleu_report.json     corpus BLEU, sentence BLEU per test example, model info
    attention_comparison.json
    training_history.json
    attention/           attention heatmaps for sample translations
  tests/                 pytest tests (pipeline and API)
```

---

## Setup and run

Use Python 3.10 or newer.

```bash
pip install -r requirements.txt

# 1. Preprocess: clean, split 80/10/10, augment the training split, build vocabularies
python3 data/preprocessing.py

# 2. Train (about 1 to 2 minutes on a laptop CPU; early stopping usually stops it near epoch 120)
python3 model/train.py                       # Bahdanau, from config.py
python3 model/train.py --attention luong     # optional: Luong attention (overwrites the artifacts)

# 3. Evaluate on the test split (writes results/bleu_report.json and attention plots)
python3 model/evaluate.py

# 4. Tests (optional)
python3 -m pytest -q

# 5. Launch the app, then open http://127.0.0.1:5000
python3 app.py
```

If you retrain with Luong, run `python3 model/train.py` again (Bahdanau) and `python3 model/evaluate.py`
to restore the default model.

**Speech:** gTTS needs an internet connection. When it fails, the app falls back to pyttsx3, which needs a
system speech engine: eSpeak NG on Linux (`sudo apt install espeak-ng`), or the built-in voices on Windows and macOS.
If neither works, `/speak` returns a clear error and the text is still shown.

### API

| Method and path | Body | Response |
|---|---|---|
| `POST /translate` | `{"gloss": "ME SCHOOL GO", "decoding": "beam", "beam_width": 3, "attention": false}` | `{sentence, tokens, oov, suggestions, decoding, beam_width, attention}` |
| `POST /speak` | `{"text": "...", "voice": "English (India)"}` | `{"url": "/audio/<file>"}` |
| `GET /audio/<file>` | | the cached mp3 or wav |
| `GET /vocab` | | JSON list of known gloss tokens |
| `GET /metrics` | | BLEU scores, model info, attention comparison |

Requests with `"attention": true` use greedy decoding, so the heatmap matches the sentence shown.

---

## Results

Test split: 101 pairs (80/10/10 split, seed 42, 1,005 pairs in the dataset). Corpus BLEU is from sacreBLEU, lowercased.

| Model | Decoding | BLEU-4 | Exact match | Best val loss | Epochs | Parameters |
|---|---|---|---|---|---|---|
| **Bahdanau** (default) | beam 3 | **54.4** | **17.8%** | 0.938 | 99 | 571,676 |
| Bahdanau | greedy | 53.6 | | | | |

These are from `results/bleu_report.json` (one run, not an average over seeds). An earlier comparison with Luong attention
(on the first 1,000 pairs) favoured Bahdanau, and `ATTENTION = "luong"` in `config.py` lets you repeat it. The About page may show the
older comparison file.

Sentence-level BLEU is in `results/bleu_report.json`. Attention heatmaps for the first six test pairs are in `results/attention/`.

### Where the model is strong and weak

- **Strong:** common daily and medical patterns, such as `TOMORROW ME LUDHIANA GO` and `ME COUGH HAVE`.
  Exact-match examples are often the templated sentences in the dataset.
- **Weak:** rare sign combinations, and short inputs that are not in the data. For example, `YOU NAME WHAT`
  produces `What is the Physics teacher's name?`. The correct pattern (`NAME YOUR WHAT`) is in the training set,
  but it appears only once, and the model confuses it with the much more common `X TEACHER NAME WHAT` template.
- **Wrong subject words:** the model often picks a plausible but wrong topic word, such as `school` for
  `science`. The fix is more examples for each topic, or a copy mechanism for names and topics.

### Why the test score may be optimistic

Most sentences in the dataset follow a few templates with different names and topics, for example
`TOMORROW X MEET ME`. A random split can put the same template in train and test. A split grouped by template
would give a stricter score. The app shows the current numbers and does not claim more.

---

## Demo script (5 phrases)

Start the app with `python3 app.py`, then enter these in the gloss box in order.

| # | Gloss input | Expected English | Voice |
|---|---|---|---|
| 1 | `TOMORROW ME LUDHIANA GO` | I am going to Ludhiana tomorrow. | English (India) |
| 2 | `MEDICINE WEAKNESS GIVE PLEASE` | Please give me medicine for weakness. | English (US) |
| 3 | `TOMORROW KAVITA MEET ME` | I will meet Kavita tomorrow. | English (India) |
| 4 | `LAB COAT MY HOME FORGOT` | I forgot my lab coat at home. | English (US) |
| 5 | `ME HUNGRY APPLE EAT WANT` | I am hungry and want to eat an apple. | English (India) |

Then turn on **Show attention heatmap** for phrase 1 to show which signs the model used for each word.
Finally, enter `YOU NAME WHAT` to show a known weakness. The model gives a fluent but wrong answer, and the
limit is in the data, not the interface.

---

## Dataset

`data/isl_gloss_text.csv` has 1,000 `gloss,text` pairs from the team's ISL gloss-English file.
It covers daily life, medical visits and college. It is well above the 50 pairs the brief asked for as a
starting sample, but it is still small and template-heavy.

Preprocessing (`data/preprocessing.py`):
- Lowercases and normalizes the English text, and keeps apostrophes and hyphens inside words (`doctor's`, `x-ray`).
- Splits 80/10/10 before augmentation, so augmented copies never reach validation or test.
- Builds vocabularies from the training split only. Unknown words map to `<unk>`.
- Adds `<start>` and `<end>` to each target sentence and pads sequences to a fixed length.

Augmentation (`data/augment.py`, training split only):
- **Synonym swaps** where the gloss shows the same concept (`TASTY` to `delicious`, `DOCTOR` to `physician`).
  Case is kept, so `Doctor` becomes `Physician`.
- **Gloss word dropout** removes one non-essential sign and keeps the sentence. Negation, question words and pronouns are never removed.

The training split grew from 800 to 953 pairs after augmentation.

**Medical safety:** the dataset includes medication and dosing sentences. Those need a medical reviewer before
any real use. The app shows a disclaimer.

---

## Viva notes: how attention works

1. **Why attention?** The encoder compresses the whole gloss sequence into a few numbers. For a long input,
   that bottleneck loses detail. Attention lets the decoder look back at every gloss token at each output step.
2. **Step by step.** At each English word, attention scores each gloss token against the decoder state,
   turns the scores into weights with softmax, and takes the weighted sum of encoder states. That sum is the
   context vector. The weights add up to 1, and padding gets weight 0.
3. **Bahdanau (additive).** The score is `v^T tanh(W1 s_j + W2 h)`. It uses the previous decoder state, before the
   RNN step for the current word.
4. **Luong (multiplicative).** The score is `h^T W s_j`. The RNN runs first, and attention uses the new state.
5. **What the heatmap shows.** Each row is an English word and each column is a sign. A bright cell means the
   model relied on that sign to choose the word, for example `ME` and `WHAT` for `I` and `What`.
6. **Training.** Teacher forcing feeds the true previous word. The loss is cross-entropy, masked so padding
   does not count. Adam with gradient clipping. Early stopping on validation loss.
7. **BLEU.** It measures n-gram overlap with the reference, from 1-grams to 4-grams, with a brevity penalty.
   It does not measure meaning, so exact match and manual checks matter too.

---

## Limits and next steps

- The model is trained on one team dataset, mostly templates. More varied real data is the biggest gain.
- Sign recognition from video is experimental and its accuracy is not measured (one clip per sign so far).
- Speech depends on gTTS (internet) or pyttsx3 (system engine).
- Next steps: a template-grouped split, a copy mechanism for names and topics, and a medical review of the
  flagged dosing sentences.

## React web app (main interface)

The premium interface lives in `frontend/` (React 18, Vite, Tailwind, Framer Motion, Lucide). Flask serves its build at `/`. The original page is still at `/classic`.

### Run on Windows (VS Code)

1. Install Python 3.10 to 3.12 and Node.js 18 or newer.
2. In a terminal inside the project folder:
   ```
   py -m venv .venv
   .venv\Scripts\activate
   pip install -r requirements.txt
   python data\preprocessing.py
   python model\train.py
   python model\evaluate.py
   ```
   Skip the last two lines if `model\artifacts` already contains a trained model.
3. Build the web app once (a prebuilt `frontend\dist` is included in the zip):
   ```
   cd frontend
   npm install
   npm run build
   cd ..
   ```
4. Start the server and open http://127.0.0.1:5000
   ```
   python app.py
   ```
5. For development with hot reload, run `npm run dev` inside `frontend` (http://127.0.0.1:5173). It proxies `/api` to Flask on port 5000.

### API

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health` | Model, recognition and speech status |
| POST | `/api/translate` | Gloss sequence to English sentence (beam or greedy, optional attention) |
| POST | `/api/recognize` | Landmark frames or video upload. Returns 503 `not_trained` until a recognizer is trained |
| POST | `/api/speech` | Text to audio URL (gTTS online, pyttsx3 offline fallback) |
| GET | `/api/vocab` | Known gloss tokens |
| GET | `/api/videos` | Filed training clips per sign, with file names |
| GET | `/api/clip/<file>` | Stream one training clip |
| GET | `/api/metrics` | BLEU results and attention comparison |
| GET | `/api/history` | Saved translations (`q`, `from`, `to`, `language`, `limit`) |
| POST | `/api/history` | Save one translation |
| DELETE | `/api/history/<id>` | Delete one translation (404 if missing) |
| DELETE | `/api/history` | Delete all translations |
| GET | `/api/history/export?format=json\|csv` | Download history |

### Honest status

- **Sign recognition is experimental.** It matches your filed clips with DTW. Each sign has one clip so far, so its accuracy cannot be measured, and answers can be wrong. The browser's hand tracker differs from the one used to build the templates, which is why the site has a "Teach the site" correction.
- **Only English output is connected.** Hindi, Telugu, Tamil, Kannada, Malayalam, Bengali and Marathi are listed but disabled.
- **Accounts are not connected.** Login and sign-up validate the form and then say so. Nothing is stored.
- **Offline speech needs eSpeak** (for pyttsx3). gTTS needs internet access.
- **BLEU numbers** come from a random 100-pair test split and are not a measure of real-world accuracy. Model output can be wrong for glosses the training data rarely covers.
- Accuracy percentages are not shown anywhere in the app.

### Tests

```
python -m pytest -q
cd frontend && npm run lint:imports
```

## Video recognition (experimental)

Sign recognition runs in the Flask app and, with the browser's own MediaPipe hand tracking, in the one-file build.

1. **Model.** `models/hand_landmark_full.tflite` is MediaPipe's hand-landmark model (Apache-2.0), taken from the `@mediapipe/hands` npm package. The palm detector is not included, so the hand is found by searching crops of the frame instead. This is slower and less reliable.
2. **Clips.** Put labelled clips in `data/videos/<GLOSS>/` and list them in `data/videos/manifest.csv` (columns: file, gloss, english, md5, status). Only rows with status `filed` are used.
3. **Train.** `python3 recognition/train.py` extracts landmarks (cached in `data/videos/landmarks/`), writes `recognition/artifacts/templates.json`, and writes `results/recognition_report.json` with leave-one-clip-out results.
4. **Use.** Restart `python3 app.py`. `POST /api/recognize` accepts an uploaded video or a landmark sequence, and returns one gloss per capture, or a clear error when no hand is found or the sign is not recognized.

With only a few clips per sign, accuracy is low. Recognition needs roughly 20 to 30 clips per sign before its results are worth relying on.

## Face and expression analysis

`python3 recognition/analyze.py` measures each filed clip with face landmarks and hand landmarks:

- **Face.** `models/face_detection_short_range.tflite` finds the face, and `models/face_landmark.tflite` gives 468 points (both MediaPipe, Apache-2.0, taken from the `@mediapipe/face_mesh` npm package).
- **Measures per frame.** Mouth opening and width, eyebrow height, eye opening, and the distance from the nearest hand to the mouth. Distances are divided by face height.
- **Output.** `data/videos/analysis/*.json` holds the per-frame series, and `results/video_analysis.json` holds the per-clip summary.

These are measurements, not sign labels. The recognizer does not use them yet, and the browser build does not track faces yet. Most clips show the signer in side profile, which weakens expression detail.
#   I S L - - - I N D I A N - S I G N - L A N G U A G E -  
 