"""Evaluate the trained model on the test split.

    python3 model/evaluate.py

Writes:
  results/bleu_report.json        corpus BLEU (greedy and beam), sentence BLEU per example, model info
  results/attention/*.png         attention heatmaps for sample translations
and prints a table of gloss, reference, prediction and sentence BLEU.

BLEU is computed with sacreBLEU, lowercased, so capitalization does not count against the model.
"""
import json
import re
import sys
import time
import warnings
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402
import sacrebleu  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import config  # noqa: E402
from data.preprocessing import read_pairs, tokenize_gloss  # noqa: E402
from data.preprocessing import detokenize  # noqa: E402
from model.seq2seq import beam_search_decode, greedy_decode, load_trained  # noqa: E402

warnings.filterwarnings("ignore")
N_HEATMAPS = 6


def decode_ids_to_text(ids, tgt_vocab, casing):
    return detokenize(tgt_vocab.decode(ids), casing)


def count_params(model) -> int:
    return int(sum(np.prod(v.shape) for v in model.trainable_variables))


def plot_attention(weights, src_tokens, out_tokens, title, path: Path):
    """weights: (T_out, T_src). Rows are output words, columns are gloss signs."""
    weights = weights[: len(out_tokens), : len(src_tokens)]
    fig, ax = plt.subplots(figsize=(1 + 0.7 * len(src_tokens), 1 + 0.5 * len(out_tokens)))
    im = ax.imshow(weights, cmap="viridis", vmin=0, vmax=1)
    ax.set_xticks(range(len(src_tokens)))
    ax.set_xticklabels(src_tokens, rotation=45, ha="right")
    ax.set_yticks(range(len(out_tokens)))
    ax.set_yticklabels(out_tokens)
    for i in range(weights.shape[0]):
        for j in range(weights.shape[1]):
            ax.text(j, i, f"{weights[i, j]:.2f}", ha="center", va="center",
                    color="white" if weights[i, j] < 0.6 else "black", fontsize=8)
    ax.set_xlabel("Gloss signs (input)")
    ax.set_ylabel("English words (output)")
    ax.set_title(title, fontsize=10)
    fig.colorbar(im, ax=ax, fraction=0.046, pad=0.04, label="attention weight")
    fig.tight_layout()
    fig.savefig(path, dpi=130)
    plt.close(fig)


def main():
    model, src_vocab, tgt_vocab, cfg = load_trained(config.ARTIFACT_DIR)
    casing = json.loads((config.ARTIFACT_DIR / "casing.json").read_text(encoding="utf-8"))
    test = read_pairs(config.SPLIT_DIR / "test.csv")
    max_len = cfg["max_tgt"] - 1
    beam = config.BEAM_WIDTH

    rows, greedy_hyps, beam_hyps, refs = [], [], [], []
    for p in test:
        src_tokens = tokenize_gloss(p["gloss"])
        src_ids = src_vocab.encode(src_tokens) or [1]
        g_ids, _ = greedy_decode(model, src_ids, max_len)
        b_ids = beam_search_decode(model, src_ids, beam, max_len)
        g_text = decode_ids_to_text(g_ids, tgt_vocab, casing)
        b_text = decode_ids_to_text(b_ids, tgt_vocab, casing)
        greedy_hyps.append(g_text)
        beam_hyps.append(b_text)
        refs.append(p["text"])
        rows.append({
            "gloss": p["gloss"], "reference": p["text"],
            "prediction_beam": b_text, "prediction_greedy": g_text,
            "sentence_bleu_beam": round(sacrebleu.sentence_bleu(b_text, [p["text"]], lowercase=True).score, 2),
            "oov_gloss_tokens": [t for t in src_tokens if t not in src_vocab.stoi],
        })

    corpus_greedy = sacrebleu.corpus_bleu(greedy_hyps, [refs], lowercase=True)
    corpus_beam = sacrebleu.corpus_bleu(beam_hyps, [refs], lowercase=True)
    exact_beam = sum(r["prediction_beam"].lower() == r["reference"].lower() for r in rows)

    # Table
    def clip(s, n):
        return s if len(s) <= n else s[: n - 1] + "…"
    print(f"{'gloss':<38} {'reference':<40} {'prediction (beam)':<40} {'sBLEU':>6}")
    print("-" * 128)
    for r in rows:
        print(f"{clip(r['gloss'], 38):<38} {clip(r['reference'], 40):<40} "
              f"{clip(r['prediction_beam'], 40):<40} {r['sentence_bleu_beam']:>6.1f}")
    print("-" * 128)
    print(f"Test pairs: {len(rows)}   attention: {cfg['attention']}   beam width: {beam}")
    print(f"Corpus BLEU  greedy: {corpus_greedy.score:.2f}   beam: {corpus_beam.score:.2f}")
    print(f"Exact match (beam): {exact_beam}/{len(rows)} = {100 * exact_beam / len(rows):.1f}%")

    # Attention heatmaps for the first N test examples (greedy decoding gives one weight row per word).
    att_dir = config.RESULTS_DIR / "attention"
    att_dir.mkdir(parents=True, exist_ok=True)
    for f in att_dir.glob("*.png"):
        f.unlink()
    for i, p in enumerate(test[:N_HEATMAPS]):
        src_tokens = tokenize_gloss(p["gloss"])
        src_ids = src_vocab.encode(src_tokens) or [1]
        g_ids, weights = greedy_decode(model, src_ids, max_len)
        out_tokens = [t for t in tgt_vocab.decode(g_ids)]
        if not out_tokens:
            continue
        plot_attention(weights, src_tokens, out_tokens,
                       f"{cfg['attention'].title()} attention: {p['gloss']}",
                       att_dir / f"attention_{i + 1:02d}.png")

    report = {
        "generated_at": time.strftime("%Y-%m-%d %H:%M:%S"),
        "model": {
            "attention": cfg["attention"], "embed_dim": cfg["embed_dim"], "hidden_dim": cfg["hidden_dim"],
            "encoder": "BiGRU", "decoder": "GRU", "trainable_params": count_params(model),
            "src_vocab": cfg["src_vocab"], "tgt_vocab": cfg["tgt_vocab"],
            "epochs_run": cfg.get("epochs_run"), "best_val_loss": cfg.get("best_val_loss"),
        },
        "test_size": len(rows),
        "beam_width": beam,
        "corpus_bleu": {
            "greedy": round(corpus_greedy.score, 2),
            "beam": round(corpus_beam.score, 2),
            "signature": str(corpus_beam.format()) if hasattr(corpus_beam, "format") else "",
        },
        "exact_match_beam_pct": round(100 * exact_beam / len(rows), 1),
        "sentences": rows,
    }
    config.RESULTS_DIR.mkdir(parents=True, exist_ok=True)
    (config.RESULTS_DIR / "bleu_report.json").write_text(
        json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"saved {config.RESULTS_DIR / 'bleu_report.json'} and attention plots in {att_dir}")


if __name__ == "__main__":
    main()
