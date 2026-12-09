"""Preprocessing for ISL-Voice.

What this file does:
  1. Cleans the English text (lowercase, normalize quotes, keep apostrophes and hyphens inside words).
  2. Tokenizes gloss (whitespace split, uppercase) and English (NLTK regexp tokenizer).
  3. Splits the raw pairs 80/10/10 BEFORE augmentation, so augmented copies never leak into val/test.
  4. Builds vocabularies from the training split only (unknown words map to <unk>).
  5. Adds <start> and <end> to every target sentence, and pads sequences to a fixed length.

Run from the project folder:
    python3 data/preprocessing.py
"""
import csv
import json
import random
import re
import sys
from collections import Counter
from pathlib import Path

import numpy as np
from nltk.tokenize import regexp_tokenize

# Allow running this file directly: make the project root importable for config.py.
ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import config  # noqa: E402

PAD, UNK, START, END = "<pad>", "<unk>", "<start>", "<end>"
SPECIALS = [PAD, UNK, START, END]
PAD_ID, UNK_ID, START_ID, END_ID = 0, 1, 2, 3

# Word-level English tokens: letters/digits, with internal ' or - kept (doctor's, x-ray), plus . ? ! ,
ENGLISH_PATTERN = r"[a-z0-9]+(?:['\-][a-z0-9]+)*|[.?!,]"


def clean_text(text: str) -> str:
    """Lowercase and normalize quotes and spaces. Punctuation is kept for tokenization."""
    text = text.strip().lower()
    text = text.replace("’", "'").replace("‘", "'")
    text = text.replace("“", '"').replace("”", '"').replace('"', "")
    return re.sub(r"\s+", " ", text)


def tokenize_text(text: str) -> list[str]:
    return regexp_tokenize(clean_text(text), ENGLISH_PATTERN)


def detokenize(tokens: list[str], casing: dict | None = None) -> str:
    """Rebuild a readable sentence from model output tokens.

    The model works in lowercase. `casing` (learned from the training texts) restores forms such as
    "Science", "ECG", "X-ray" and "I" that are capitalized in normal English but not at sentence start.
    """
    casing = casing or {}
    words = [casing.get(t, t) for t in tokens if t not in SPECIALS]
    text = " ".join(words)
    text = re.sub(r"\s+([.?!,])", r"\1", text).strip()
    if not text:
        return ""
    return text[0].upper() + text[1:]


ORIGINAL_PATTERN = r"[A-Za-z0-9]+(?:['\-][A-Za-z0-9]+)*|[.?!,]"


def build_casing(texts: list[str]) -> dict:
    """Most common capitalization of each word, looking only at non-sentence-initial positions.
    Words that are never capitalized mid-sentence stay lowercase."""
    from collections import defaultdict
    forms = defaultdict(Counter)
    for text in texts:
        toks = regexp_tokenize(text.replace('"', ""), ORIGINAL_PATTERN)
        for i, tok in enumerate(toks):
            if i == 0:
                continue
            forms[tok.lower()][tok] += 1
    casing = {}
    for lower, counter in forms.items():
        form, _ = counter.most_common(1)[0]
        if form != lower:
            casing[lower] = form
    return casing


def tokenize_gloss(gloss: str) -> list[str]:
    return gloss.strip().upper().split()


class Vocab:
    """Token <-> id mapping. Save/load as JSON so the app uses the exact training vocabulary."""

    def __init__(self, tokens: list[str]):
        self.itos = SPECIALS + sorted(set(tokens) - set(SPECIALS))
        self.stoi = {t: i for i, t in enumerate(self.itos)}

    def __len__(self):
        return len(self.itos)

    def encode(self, tokens: list[str]) -> list[int]:
        return [self.stoi.get(t, UNK_ID) for t in tokens]

    def decode(self, ids: list[int]) -> list[str]:
        return [self.itos[i] for i in ids]

    def save(self, path: Path):
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps({"itos": self.itos}, ensure_ascii=False, indent=1), encoding="utf-8")

    @classmethod
    def load(cls, path: Path) -> "Vocab":
        v = cls([])
        v.itos = json.loads(path.read_text(encoding="utf-8"))["itos"]
        v.stoi = {t: i for i, t in enumerate(v.itos)}
        return v


def pad_sequences(seqs: list[list[int]], max_len: int) -> np.ndarray:
    out = np.full((len(seqs), max_len), PAD_ID, dtype=np.int32)
    for i, s in enumerate(seqs):
        s = s[:max_len]
        out[i, : len(s)] = s
    return out


def read_pairs(path: Path) -> list[dict]:
    with path.open(encoding="utf-8", newline="") as f:
        return [{"gloss": r["gloss"].strip(), "text": r["text"].strip()} for r in csv.DictReader(f)]


def write_pairs(path: Path, pairs: list[dict]):
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=["gloss", "text"])
        w.writeheader()
        w.writerows(pairs)


def split_pairs(pairs: list[dict], ratios=config.SPLIT, seed=config.RANDOM_SEED):
    """Shuffle once with a fixed seed, then cut into train, val and test."""
    items = pairs[:]
    random.Random(seed).shuffle(items)
    n = len(items)
    n_train = int(round(ratios[0] * n))
    n_val = int(round(ratios[1] * n))
    return items[:n_train], items[n_train:n_train + n_val], items[n_train + n_val:]


def build_vocabs(train_pairs: list[dict]):
    src = Vocab([t for p in train_pairs for t in tokenize_gloss(p["gloss"])])
    tgt = Vocab([t for p in train_pairs for t in tokenize_text(p["text"])])
    max_src = max(len(tokenize_gloss(p["gloss"])) for p in train_pairs)
    max_tgt = min(config.MAX_TARGET_LEN, max(len(tokenize_text(p["text"])) for p in train_pairs) + 2)
    return src, tgt, max_src, max_tgt


def main():
    from augment import augment_pairs  # local import keeps this file importable without augment.py

    pairs = read_pairs(config.DATA_CSV)
    train, val, test = split_pairs(pairs)
    write_pairs(config.SPLIT_DIR / "val.csv", val)
    write_pairs(config.SPLIT_DIR / "test.csv", test)

    # Augment the training split only.
    train_aug = augment_pairs(train) if config.AUGMENT else train
    write_pairs(config.SPLIT_DIR / "train.csv", train_aug)

    src_vocab, tgt_vocab, max_src, max_tgt = build_vocabs(train_aug)
    config.ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)
    src_vocab.save(config.ARTIFACT_DIR / "src_vocab.json")
    casing = build_casing([p["text"] for p in train_aug])
    (config.ARTIFACT_DIR / "casing.json").write_text(json.dumps(casing, indent=1, ensure_ascii=False), encoding="utf-8")
    tgt_vocab.save(config.ARTIFACT_DIR / "tgt_vocab.json")
    (config.ARTIFACT_DIR / "lengths.json").write_text(
        json.dumps({"max_src": max_src, "max_tgt": max_tgt}, indent=1), encoding="utf-8")

    summary = {
        "total_pairs": len(pairs),
        "train_raw": len(train), "train_after_augment": len(train_aug),
        "val": len(val), "test": len(test),
        "src_vocab": len(src_vocab), "tgt_vocab": len(tgt_vocab),
        "max_src_len": max_src, "max_tgt_len": max_tgt,
    }
    print(json.dumps(summary, indent=2))
    return summary


if __name__ == "__main__":
    main()
