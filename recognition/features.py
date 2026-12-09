"""Turn a landmark sequence into a fixed-length, scale-free feature sequence, and match with DTW."""
import numpy as np

LENGTH = 24           # every sequence is resampled to this many frames
MIN_VALID = 4         # fewer frames with a hand than this is too little to recognize


def features(seq: np.ndarray):
    """(T, 21, 3) landmarks with NaN gaps -> (LENGTH, 42) features, or None if too little hand data."""
    seq = np.asarray(seq, dtype=np.float64)
    if seq.size == 0:
        return None
    valid = ~np.isnan(seq).any(axis=(1, 2))
    if valid.sum() < MIN_VALID:
        return None
    first, last = np.where(valid)[0][[0, -1]]    # keep only the stretch where a hand is seen,
    seq = seq[first:last + 1]                    # so empty lead-in and tail frames do not count
    idx = np.arange(len(seq))
    filled = seq.copy()
    for j in range(21):
        for k in range(2):                       # x and y; z is not used
            col = filled[:, j, k]
            ok = ~np.isnan(col)
            filled[:, j, k] = np.interp(idx, idx[ok], col[ok])
    xy = filled[:, :, :2]
    rel = xy - xy[:, 0:1, :]                     # wrist-centred
    scale = np.linalg.norm(rel[:, 9, :], axis=1).mean()   # wrist to middle knuckle
    if scale < 1e-6:
        return None
    rel = (rel / scale).reshape(len(seq), -1)     # (T, 42)
    t_old = np.linspace(0, 1, len(rel))
    t_new = np.linspace(0, 1, LENGTH)
    return np.stack([np.interp(t_new, t_old, rel[:, c]) for c in range(rel.shape[1])], axis=1)


def dtw(a: np.ndarray, b: np.ndarray) -> float:
    """Dynamic time warping distance between two (LENGTH, D) sequences, averaged over the path length."""
    n, m = len(a), len(b)
    cost = np.linalg.norm(a[:, None, :] - b[None, :, :], axis=2)
    acc = np.full((n + 1, m + 1), np.inf)
    acc[0, 0] = 0.0
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            acc[i, j] = cost[i - 1, j - 1] + min(acc[i - 1, j], acc[i, j - 1], acc[i - 1, j - 1])
    return float(acc[n, m] / (n + m))


def classify(query: np.ndarray, templates: list[dict], reject_above: float):
    """Nearest training clip under DTW. Returns (gloss or None, best distance, runner-up gloss distance)."""
    scored = []
    for t in templates:
        scored.append((dtw(query, np.asarray(t["features"])), t["gloss"]))
    scored.sort(key=lambda x: x[0])
    best_dist, best_gloss = scored[0]
    rival = next((d for d, g in scored if g != best_gloss), float("inf"))
    if best_dist > reject_above:
        return None, best_dist, rival
    return best_gloss, best_dist, rival
