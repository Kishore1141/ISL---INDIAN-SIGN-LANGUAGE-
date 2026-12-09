"""Train the ISL-Voice seq2seq model.

    python3 model/train.py                       # uses config.py
    python3 model/train.py --attention luong     # switch attention without editing config.py

Training details:
  * Teacher forcing: the decoder is fed the true previous word.
  * Masked sparse categorical cross-entropy: padding positions do not count in the loss.
  * Adam optimizer with gradient clipping.
  * Early stopping on validation loss; the best checkpoint is saved as seq2seq.weights.h5.
"""
import argparse
import json
import sys
import time
import warnings
from pathlib import Path

import numpy as np
import tensorflow as tf

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import config  # noqa: E402
from data.preprocessing import (PAD_ID, START_ID, END_ID, Vocab, pad_sequences,  # noqa: E402
                                read_pairs, tokenize_gloss, tokenize_text)
from model.seq2seq import build_model  # noqa: E402

# Keras prints a masking warning for the BiGRU; masking was verified to work (padding does not change states).
warnings.filterwarnings("ignore", message=".*does not support masking.*")
warnings.filterwarnings("ignore", message=".*unbuilt state.*")

loss_fn = tf.keras.losses.SparseCategoricalCrossentropy(from_logits=True, reduction="none")


def masked_loss(y_true, logits):
    per_token = loss_fn(y_true, logits)
    mask = tf.cast(tf.not_equal(y_true, PAD_ID), tf.float32)
    return tf.reduce_sum(per_token * mask) / tf.maximum(tf.reduce_sum(mask), 1.0)


@tf.function
def train_step(model, optimizer, src, tgt_in, tgt_out):
    with tf.GradientTape() as tape:
        logits = model((src, tgt_in), training=True)
        loss = masked_loss(tgt_out, logits)
    grads = tape.gradient(loss, model.trainable_variables)
    grads, _ = tf.clip_by_global_norm(grads, config.CLIP_NORM)
    optimizer.apply_gradients(zip(grads, model.trainable_variables))
    return loss


def encode_split(pairs, src_vocab, tgt_vocab, max_src, max_tgt):
    """Return padded source ids, decoder inputs (<start> + words) and targets (words + <end>)."""
    src = pad_sequences([src_vocab.encode(tokenize_gloss(p["gloss"])) for p in pairs], max_src)
    tgt_full = pad_sequences(
        [[START_ID] + tgt_vocab.encode(tokenize_text(p["text"])) + [END_ID] for p in pairs], max_tgt)
    return src, tgt_full[:, :-1], tgt_full[:, 1:]               # both (N, max_tgt - 1)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--attention", choices=["bahdanau", "luong"], default=config.ATTENTION)
    ap.add_argument("--epochs", type=int, default=config.EPOCHS)
    ap.add_argument("--patience", type=int, default=config.EARLY_STOPPING_PATIENCE)
    ap.add_argument("--batch", type=int, default=config.BATCH_SIZE)
    args = ap.parse_args()

    tf.keras.utils.set_random_seed(config.RANDOM_SEED)
    rng = np.random.default_rng(config.RANDOM_SEED)

    artifacts = config.ARTIFACT_DIR
    artifacts.mkdir(parents=True, exist_ok=True)
    config.RESULTS_DIR.mkdir(parents=True, exist_ok=True)

    src_vocab = Vocab.load(artifacts / "src_vocab.json")
    tgt_vocab = Vocab.load(artifacts / "tgt_vocab.json")
    lengths = json.loads((artifacts / "lengths.json").read_text(encoding="utf-8"))
    max_src, max_tgt = lengths["max_src"], lengths["max_tgt"]

    train_pairs = read_pairs(config.SPLIT_DIR / "train.csv")
    val_pairs = read_pairs(config.SPLIT_DIR / "val.csv")
    src_tr, tin_tr, tout_tr = encode_split(train_pairs, src_vocab, tgt_vocab, max_src, max_tgt)
    src_va, tin_va, tout_va = encode_split(val_pairs, src_vocab, tgt_vocab, max_src, max_tgt)

    model_cfg = {
        "src_vocab": len(src_vocab), "tgt_vocab": len(tgt_vocab),
        "embed_dim": config.EMBED_DIM, "hidden_dim": config.HIDDEN_DIM,
        "dropout": config.DROPOUT, "attention": args.attention,
        "max_src": max_src, "max_tgt": max_tgt,
    }
    model = build_model(model_cfg)
    model((src_tr[:1], tin_tr[:1]))                             # build layers
    optimizer = tf.keras.optimizers.Adam(config.LEARNING_RATE)

    weights_path = artifacts / "seq2seq.weights.h5"
    history, best, wait = [], float("inf"), 0
    start = time.time()
    print(f"attention={args.attention}  train={len(src_tr)}  val={len(src_va)}  "
          f"src_vocab={len(src_vocab)}  tgt_vocab={len(tgt_vocab)}")
    for epoch in range(1, args.epochs + 1):
        order = rng.permutation(len(src_tr))
        losses = []
        for i in range(0, len(order), args.batch):
            b = order[i:i + args.batch]
            losses.append(float(train_step(model, optimizer, src_tr[b], tin_tr[b], tout_tr[b])))
        val_loss = float(masked_loss(tout_va, model((src_va, tin_va), training=False)))
        history.append({"epoch": epoch, "train_loss": float(np.mean(losses)), "val_loss": val_loss})

        if val_loss < best - 1e-4:                              # checkpoint on improvement
            best, wait = val_loss, 0
            model.save_weights(weights_path)
        else:
            wait += 1
        if epoch == 1 or epoch % 25 == 0:
            print(f"epoch {epoch:4d}  train {history[-1]['train_loss']:.3f}  val {val_loss:.3f}  best {best:.3f}")
        if wait >= args.patience:
            print(f"early stopping at epoch {epoch}; best validation loss {best:.3f}")
            break

    model.load_weights(weights_path)
    model_cfg["best_val_loss"] = round(best, 4)
    model_cfg["epochs_run"] = len(history)
    model_cfg["train_seconds"] = round(time.time() - start, 1)
    (artifacts / "model_config.json").write_text(json.dumps(model_cfg, indent=1), encoding="utf-8")
    (config.RESULTS_DIR / "training_history.json").write_text(json.dumps(history, indent=1), encoding="utf-8")
    print("saved", weights_path)


if __name__ == "__main__":
    main()
