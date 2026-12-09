// In-browser stand-in for the Flask API, used only by the single-file build.
// It runs the trained model, applies the same validation and text rules as app.py and db.py,
// and keeps history in this browser's localStorage. Speech and video recognition still need the Python server.
import { ApiError } from "../lib/errors.js";
import modelJson from "./model.json";
import videosJson from "./videos.json";
import templatesJson from "./templates.json";
import { recognize as recognizeLandmarks } from "./recognizer.js";
import { Seq2SeqModel } from "./seq2seq.js";

const MAX_GLOSS_TOKENS = 12;
const MAX_TEXT_CHARS = 300;
const LANGUAGES_AVAILABLE = ["en"];
const HISTORY_KEY = "isl-voice-history-v1";
const SPECIALS = ["<pad>", "<unk>", "<start>", "<end>"];

const model = new Seq2SeqModel(modelJson);
const casing = modelJson.casing;
const VOCAB = modelJson.src_itos.slice(4).sort();

// ----- text rules (same as data/preprocessing.py) -----

function tokenizeGloss(gloss) {
  return gloss.trim().toUpperCase().split(/\s+/).filter(Boolean);
}

function detokenize(tokens) {
  const words = tokens.filter((t) => !SPECIALS.includes(t)).map((t) => casing[t] || t);
  let text = words.join(" ").replace(/\s+([.?!,])/g, "$1").trim();
  if (!text) return "";
  return text[0].toUpperCase() + text.slice(1);
}

// difflib.SequenceMatcher ratio, used for "did you mean" suggestions.
function matchSize(a, b, alo, ahi, blo, bhi) {
  let best = { i: alo, j: blo, size: 0 };
  for (let i = alo; i < ahi; i++) {
    for (let j = blo; j < bhi; j++) {
      let k = 0;
      while (i + k < ahi && j + k < bhi && a[i + k] === b[j + k]) k++;
      if (k > best.size) best = { i, j, size: k };
    }
  }
  if (best.size === 0) return 0;
  const { i, j, size } = best;
  return size
    + matchSize(a, b, alo, i, blo, j)
    + matchSize(a, b, i + size, ahi, j + size, bhi);
}

function similarity(a, b) {
  const total = a.length + b.length;
  if (total === 0) return 1;
  return (2 * matchSize(a, b, 0, a.length, 0, b.length)) / total;
}

function closeMatches(word, options, n = 3, cutoff = 0.6) {
  return options
    .map((x) => ({ score: similarity(word, x), x }))
    .filter((r) => r.score >= cutoff)
    .sort((p, q) => (q.score - p.score) || (q.x < p.x ? -1 : q.x > p.x ? 1 : 0))
    .slice(0, n)
    .map((r) => r.x);
}

// ----- translation (same flow as app.py _translate_payload) -----

function translatePayload(data) {
  const gloss = String(data.gloss ?? "").trim();
  if (!gloss) throw new ApiError("Enter at least one gloss, for example ME SCHOOL GO.", 400);
  const tokens = tokenizeGloss(gloss);
  if (tokens.length > MAX_GLOSS_TOKENS) {
    throw new ApiError(`Please use at most ${MAX_GLOSS_TOKENS} glosses per sentence.`, 400);
  }
  const wantAttention = Boolean(data.attention);
  let decoding = wantAttention ? "greedy" : String(data.decoding ?? "beam").toLowerCase();
  if (decoding !== "beam" && decoding !== "greedy") throw new ApiError("decoding must be 'beam' or 'greedy'.", 400);
  const requestedBeam = Number.parseInt(data.beam_width ?? 3, 10);
  if (Number.isNaN(requestedBeam)) throw new ApiError("beam_width must be a whole number.", 400);
  const beamWidth = Math.max(1, Math.min(8, requestedBeam));

  const oov = tokens.filter((t) => !model.srcStoi.has(t));
  const suggestions = {};
  for (const t of oov) suggestions[t] = closeMatches(t, VOCAB);
  const srcIds = tokens.map((t) => model.srcStoi.get(t) ?? 1);
  if (srcIds.length === 0) srcIds.push(1);

  let ids;
  let attention = null;
  if (decoding === "greedy") {
    const result = model.greedy(srcIds);
    ids = result.ids;
    if (wantAttention) {
      attention = {
        source: tokens,
        target: ids.map((i) => model.tgtItos[i]),
        weights: result.attention.slice(0, ids.length).map((row) => row.slice(0, tokens.length).map((x) => Math.round(x * 10000) / 10000)),
      };
    }
  } else {
    ids = model.beam(srcIds, beamWidth);
  }

  return {
    sentence: detokenize(ids.map((i) => model.tgtItos[i])),
    tokens,
    oov,
    suggestions,
    decoding,
    beam_width: decoding === "beam" ? beamWidth : 1,
    attention,
  };
}

// ----- history (same fields and filters as db.py, kept in localStorage) -----

function readHistory() {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY) || "{\"next\":1,\"items\":[]}");
  } catch {
    return { next: 1, items: [] };
  }
}

function writeHistory(store) {
  localStorage.setItem(HISTORY_KEY, JSON.stringify(store));
}

function listHistory({ q = "", from = "", to = "", language = "", limit = 200 } = {}) {
  const max = Math.max(1, Math.min(Number.parseInt(limit, 10) || 200, 1000));
  const needle = String(q).replace(/[%_]/g, "").toLowerCase();
  return readHistory().items
    .filter((i) => !needle || i.gloss.toLowerCase().includes(needle) || i.sentence.toLowerCase().includes(needle))
    .filter((i) => !from || i.created_at >= `${from}T00:00:00Z`)
    .filter((i) => !to || i.created_at <= `${to}T23:59:59Z`)
    .filter((i) => !language || i.language === language)
    .sort((a, b) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : b.id - a.id))
    .slice(0, max);
}

function csvCell(value) {
  const s = String(value ?? "");
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function exportHistory(format) {
  const items = listHistory({ limit: 1000 });
  if (format === "json") {
    return `data:application/json;charset=utf-8,${encodeURIComponent(JSON.stringify(items, null, 2))}`;
  }
  const header = ["id", "created_at", "language", "gloss", "sentence", "decoding", "unknown_signs"];
  const rows = items.map((i) => [i.id, i.created_at, i.language, i.gloss, i.sentence, i.decoding, i.oov.join(" ")]);
  const text = [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
  return `data:text/csv;charset=utf-8,${encodeURIComponent(text)}`;
}

const SPEECH_OFFLINE = "Spoken output needs the Python server (gTTS). Run python app.py for audio. Text translation works here.";

export const localApi = {
  health: async () => ({
    status: "ok",
    model_loaded: true,
    model_error: null,
    recognition: templatesJson.templates.length ? "experimental" : "not_trained",
    speech: { primary: "gTTS (server only)", fallback: "pyttsx3 (server only)" },
    languages_available: LANGUAGES_AVAILABLE,
    frontend_built: true,
    engine: "in-browser",
  }),
  vocab: async () => VOCAB,
  metrics: async () => modelJson.metrics,
  videos: async () => videosJson,
  translate: async (payload) => translatePayload(payload || {}),
  speech: async () => { throw new ApiError(SPEECH_OFFLINE, 503); },
  recognize: async (payload) => {
    if (payload instanceof FormData || !payload || !Array.isArray(payload.landmarks)) {
      throw new ApiError("Video is read in the browser on this page. Upload it on the Video page.", 400);
    }
    if (!templatesJson.templates.length) throw new ApiError("No sign clips are filed yet, so recognition is not trained.", 503);
    if (payload.landmarks.length > 90) throw new ApiError("At most 90 frames per capture.", 400);
    return recognizeLandmarks(payload.landmarks);
  },
  history: async (params = {}) => ({ items: listHistory(params) }),
  saveHistory: async (body) => {
    const gloss = String(body.gloss ?? "").trim();
    const sentence = String(body.sentence ?? "").trim();
    const language = String(body.language ?? "en");
    if (!gloss || !sentence) throw new ApiError("A gloss and a sentence are both required.", 400);
    if (gloss.length > 300 || sentence.length > 600) throw new ApiError("The gloss or sentence is too long.", 400);
    if (!LANGUAGES_AVAILABLE.includes(language)) throw new ApiError("That output language is not available yet.", 400);
    const decoding = body.decoding === "greedy" ? "greedy" : "beam";
    const store = readHistory();
    const item = {
      id: store.next,
      created_at: new Date().toISOString().replace(/\.\d{3}Z$/, "Z"),
      gloss,
      tokens: (body.tokens?.length ? body.tokens : tokenizeGloss(gloss)).map(String).slice(0, MAX_GLOSS_TOKENS * 2),
      sentence,
      language,
      decoding,
      oov: (body.oov || []).map(String).slice(0, MAX_GLOSS_TOKENS * 2),
    };
    store.next += 1;
    store.items.push(item);
    writeHistory(store);
    return item;
  },
  deleteHistory: async (id) => {
    const store = readHistory();
    const before = store.items.length;
    store.items = store.items.filter((i) => i.id !== Number(id));
    if (store.items.length === before) throw new ApiError("That translation does not exist.", 404);
    writeHistory(store);
    return { deleted: Number(id) };
  },
  clearHistory: async () => {
    const store = readHistory();
    const count = store.items.length;
    writeHistory({ next: store.next, items: [] });
    return { deleted: count };
  },
  exportUrl: (format) => exportHistory(format === "csv" ? "csv" : "json"),
  // Also used by sanity checks.
  _translatePayload: translatePayload,
};
