// In-browser version of recognition/features.py and recognition/features.py:dtw/classify.
// Landmarks are arrays of 21 [x, y, z] points per frame, or null when no hand is visible.
import templatesJson from "./templates.json";
import { ApiError } from "../lib/errors.js";

const LENGTH = templatesJson.length;   // 24 frames after resampling
const MIN_VALID = 4;

function interpSeries(values) {
  // Linear interpolation over NaN gaps, clamped at the ends (like numpy.interp).
  const n = values.length;
  const idx = [];
  for (let i = 0; i < n; i++) if (!Number.isNaN(values[i])) idx.push(i);
  if (idx.length === 0) return values;
  const out = new Array(n);
  for (let i = 0; i < n; i++) {
    if (!Number.isNaN(values[i])) { out[i] = values[i]; continue; }
    if (i <= idx[0]) { out[i] = values[idx[0]]; continue; }
    if (i >= idx[idx.length - 1]) { out[i] = values[idx[idx.length - 1]]; continue; }
    let lo = idx[0];
    for (const k of idx) { if (k < i) lo = k; else break; }
    const hi = idx.find((k) => k > i);
    const t = (i - lo) / (hi - lo);
    out[i] = values[lo] + t * (values[hi] - values[lo]);
  }
  return out;
}

export function features(frames) {
  if (frames.length === 0) return null;
  const isHand = (f) => Array.isArray(f) && f.length === 21;
  const valid = frames.filter(isHand).length;
  if (valid < MIN_VALID) return null;
  // keep only the stretch where a hand is seen, like the Python version
  const first = frames.findIndex(isHand);
  let last = frames.length - 1;
  while (!isHand(frames[last])) last--;
  frames = frames.slice(first, last + 1);
  const T = frames.length;
  // xy per frame, with NaN where no hand was seen, interpolated per coordinate
  const xy = Array.from({ length: T }, () => Array.from({ length: 21 }, () => [NaN, NaN]));
  frames.forEach((f, t) => {
    if (Array.isArray(f) && f.length === 21) f.forEach((p, j) => { xy[t][j] = [p[0], p[1]]; });
  });
  for (let j = 0; j < 21; j++) {
    for (let k = 0; k < 2; k++) {
      const col = interpSeries(xy.map((row) => row[j][k]));
      col.forEach((v, t) => { xy[t][j][k] = v; });
    }
  }
  // wrist-centred, scaled by the mean wrist-to-middle-knuckle distance
  let scaleSum = 0;
  const rel = xy.map((row) => {
    const wx = row[0][0], wy = row[0][1];
    scaleSum += Math.hypot(row[9][0] - wx, row[9][1] - wy);
    return row.map(([x, y]) => [x - wx, y - wy]);
  });
  const scale = scaleSum / T;
  if (scale < 1e-6) return null;
  const flat = rel.map((row) => row.flatMap(([x, y]) => [x / scale, y / scale]));   // (T, 42)
  // resample to LENGTH frames by linear interpolation over normalized time
  const dims = flat[0].length;
  const out = [];
  for (let s = 0; s < LENGTH; s++) {
    const pos = LENGTH === 1 ? 0 : (s / (LENGTH - 1)) * (T - 1);
    const lo = Math.floor(pos), hi = Math.min(T - 1, lo + 1), t = pos - lo;
    const frame = [];
    for (let d = 0; d < dims; d++) frame.push(flat[lo][d] + t * (flat[hi][d] - flat[lo][d]));
    out.push(frame);
  }
  return out;
}

export function dtw(a, b) {
  const n = a.length, m = b.length;
  const acc = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(Infinity));
  acc[0][0] = 0;
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      let d = 0;
      for (let k = 0; k < a[i - 1].length; k++) { const diff = a[i - 1][k] - b[j - 1][k]; d += diff * diff; }
      acc[i][j] = Math.sqrt(d) + Math.min(acc[i - 1][j], acc[i][j - 1], acc[i - 1][j - 1]);
    }
  }
  return acc[n][m] / (n + m);
}

// ---- Signs taught in this browser -------------------------------------------------
// The built-in templates were made with a different hand tracker than the one the page
// uses. A taught clip is recorded with the page's own tracker, so it matches that tracker.
const TAUGHT_KEY = "isl-voice-taught-v1";
const MAX_TAUGHT_PER_SIGN = 3;

function loadTaught() {
  try {
    const v = JSON.parse(localStorage.getItem(TAUGHT_KEY) || "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

export function taughtSigns() {
  return [...new Set(loadTaught().map((t) => t.gloss))];
}

export function clearTaught() {
  try { localStorage.removeItem(TAUGHT_KEY); } catch { /* storage blocked */ }
}

export function teach(frames, gloss) {
  const feat = features(frames);
  if (!feat) {
    throw new ApiError("No hand was clearly visible in enough frames to learn from.", 422, { status: "no_hand" });
  }
  const rounded = feat.map((row) => row.map((v) => Math.round(v * 1e4) / 1e4));
  const list = loadTaught();
  const same = list.filter((t) => t.gloss === gloss);
  if (same.length >= MAX_TAUGHT_PER_SIGN) list.splice(list.indexOf(same[0]), 1);   // drop the oldest
  list.push({ gloss, features: rounded });
  try {
    localStorage.setItem(TAUGHT_KEY, JSON.stringify(list));
  } catch {
    throw new ApiError("The browser would not store this sign. Free some site storage and try again.", 507);
  }
  return taughtSigns().length;
}

// Taught clips replace the built-in template for the same sign.
function activeTemplates() {
  const taught = loadTaught();
  const have = new Set(taught.map((t) => t.gloss));
  return [...taught.map((t) => ({ ...t, taught: true })), ...templatesJson.templates.filter((t) => !have.has(t.gloss))];
}

export function recognize(frames) {
  if (!Array.isArray(frames) || frames.length === 0) {
    throw new ApiError("Send a landmark sequence (landmarks: list of frames).", 400);
  }
  const feat = features(frames);
  if (!feat) {
    throw new ApiError("No hand was clearly visible in enough frames. Keep the hand in view and try again.", 422, { status: "no_hand" });
  }
  let best = null;
  for (const t of activeTemplates()) {
    const d = dtw(feat, t.features);
    if (!best || d < best.distance) best = { gloss: t.gloss, distance: d, taught: !!t.taught };
  }
  if (best.distance > templatesJson.reject_above) {
    throw new ApiError("This sign does not match any trained sign closely enough.", 422, { status: "low_confidence" });
  }
  return { glosses: [best.gloss], distance: Math.round(best.distance * 10000) / 10000, experimental: true, taught: best.taught };
}
