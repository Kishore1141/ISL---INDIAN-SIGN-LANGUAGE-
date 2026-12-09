"""Data augmentation for the training split.

Two methods:
  * Synonym swap: replace an English word with a synonym, only where the gloss shows the same concept.
    Example: gloss "FOOD VERY TASTY" -> "The food is very delicious." (text changes, gloss stays).
  * Gloss word dropout: remove one non-essential gloss token and keep the same target sentence.
    This teaches the model to still translate when a sign is missed by the recognizer.

Augmentation runs on TRAIN only (see preprocessing.py), so val and test stay unchanged.
"""
import random
import re

import config

# gloss token -> (English word in the text, list of synonyms)
SYNONYMS = {
    "TASTY": ("tasty", ["delicious"]),
    "DIFFICULT": ("difficult", ["hard"]),
    "DOCTOR": ("doctor", ["physician"]),
    "HELP": ("help", ["assist"]),
    "BIG": ("big", ["large"]),
    "CLOSE": ("close", ["shut"]),
    "OPEN": ("open", ["unlock"]),
}

# Never drop these: they carry meaning (negation, question, pronouns, requests).
ESSENTIAL = {"NOT", "WHAT", "WHERE", "WHEN", "HOW", "WHICH", "WHO", "QUESTION", "PLEASE", "ME", "YOU", "WANT", "HELP"}


def synonym_variants(gloss: str, text: str) -> list[tuple[str, str]]:
    variants = []
    tokens = gloss.upper().split()
    for g_tok, (word, syns) in SYNONYMS.items():
        if g_tok not in tokens:
            continue
        pattern = re.compile(rf"\b{re.escape(word)}\b", re.IGNORECASE)
        if not pattern.search(text):
            continue
        for syn in syns:
            def keep_case(m, syn=syn):
                return syn.capitalize() if m.group(0)[0].isupper() else syn
            variants.append((gloss, pattern.sub(keep_case, text, count=1)))
    return variants


def dropout_variants(gloss: str, text: str, rng: random.Random) -> list[tuple[str, str]]:
    tokens = gloss.split()
    droppable = [i for i, t in enumerate(tokens) if t not in ESSENTIAL]
    if len(tokens) < 3 or not droppable or rng.random() > config.WORD_DROPOUT_PROB:
        return []
    i = rng.choice(droppable)
    return [(" ".join(tokens[:i] + tokens[i + 1:]), text)]


def augment_pairs(pairs: list[dict], seed: int = config.RANDOM_SEED) -> list[dict]:
    """Return original pairs plus augmented copies. Duplicates are removed."""
    rng = random.Random(seed)
    out = [dict(p) for p in pairs]
    seen = {(p["gloss"], p["text"]) for p in pairs}
    for p in pairs:
        candidates = synonym_variants(p["gloss"], p["text"])
        candidates += dropout_variants(p["gloss"], p["text"], rng)
        for g, t in candidates:
            if (g, t) not in seen:
                seen.add((g, t))
                out.append({"gloss": g, "text": t})
    rng.shuffle(out)
    return out
