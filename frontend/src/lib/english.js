// Clip labels are stored as sentences ("Angry.", "Fishing net."). For single words and short
// phrases the full stop looks odd on screen, so it is dropped when shown.
export function plainEnglish(text) {
  const t = (text || "").trim();
  return t.split(/\s+/).length <= 3 && !t.includes(",") ? t.replace(/[.]$/, "") : t;
}

// "isl-word-fishing-net.mp4", "ACT.mp4", "act (1).mp4" or "3f2a9c01-good_1.mp4" -> "FISHING NET", "ACT", "ACT", "GOOD".
// Returns null when the name is not one of the known signs.
export function glossFromFilename(name, known) {
  let base = name.replace(/\.[^.]+$/, "");
  base = base.replace(/^.*isl-word-/i, "").replace(/^[0-9a-f]{8}-/i, "");
  base = base.replace(/\s*\(\d+\)$/, "").replace(/_\d+$/, "").replace(/[-_]+/g, " ").trim().toUpperCase();
  return known.has(base) ? base : null;
}
