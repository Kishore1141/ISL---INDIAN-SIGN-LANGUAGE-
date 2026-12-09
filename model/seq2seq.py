"""Seq2seq model: BiGRU encoder, attention, GRU decoder.

Architecture
------------
gloss tokens -> Embedding -> BiGRU (encoder) -> encoder states s_1..s_T
                                                    |
decoder at each step:   attention(h, s) -> context c
                        GRU([embedding(prev word); c], h) -> h'
                        Dense(tanh)([h'; c]) -> Dense(softmax over English vocabulary)

Bahdanau: attention uses the previous decoder state h (before the RNN step).
Luong:    the RNN runs first, then attention uses the new state h'.
Set the choice in config.ATTENTION. Training and inference use the same code path.
"""
import json
import warnings
from pathlib import Path

import numpy as np
import tensorflow as tf

from model.attention import build_attention

PAD_ID, UNK_ID, START_ID, END_ID = 0, 1, 2, 3

# Keras warns that GRU layers 'do not support masking'. Masking was checked: padding does not change the states.
warnings.filterwarnings("ignore", message=".*does not support masking.*")
warnings.filterwarnings("ignore", message=".*unbuilt state.*")


class Encoder(tf.keras.layers.Layer):
    def __init__(self, vocab_size, embed_dim, hidden_dim, dropout, **kwargs):
        super().__init__(**kwargs)
        self.embed = tf.keras.layers.Embedding(vocab_size, embed_dim)
        self.drop = tf.keras.layers.Dropout(dropout)
        self.bigru = tf.keras.layers.Bidirectional(
            tf.keras.layers.GRU(hidden_dim, return_sequences=True, return_state=True),
            merge_mode="concat", name="bigru")
        self.state_proj = tf.keras.layers.Dense(hidden_dim, activation="tanh")

    def call(self, src, mask, training=False):
        x = self.drop(self.embed(src), training=training)
        outputs, fwd_h, bwd_h = self.bigru(x, mask=mask, training=training)
        # Initial decoder state: a learned projection of the final forward and backward states.
        state = self.state_proj(tf.concat([fwd_h, bwd_h], axis=-1))
        return outputs, state                                   # (B, T, 2H), (B, H)


class Decoder(tf.keras.layers.Layer):
    def __init__(self, vocab_size, embed_dim, hidden_dim, dropout, attention, **kwargs):
        super().__init__(**kwargs)
        self.attention_kind = attention.lower()
        self.embed = tf.keras.layers.Embedding(vocab_size, embed_dim)
        self.drop = tf.keras.layers.Dropout(dropout)
        self.attn = build_attention(self.attention_kind, hidden_dim)
        self.cell = tf.keras.layers.GRUCell(hidden_dim)
        self.combine = tf.keras.layers.Dense(hidden_dim, activation="tanh")
        self.out = tf.keras.layers.Dense(vocab_size)

    def _run_cell(self, x, state):
        out, new_state = self.cell(x, [state])
        return new_state[0] if isinstance(new_state, (list, tuple)) else new_state

    def step(self, prev_ids, state, enc_out, mask, training=False):
        """One decoding step. Returns logits (B, V), new state (B, H), attention weights (B, T)."""
        emb = self.drop(self.embed(prev_ids), training=training)
        if self.attention_kind == "bahdanau":
            context, weights = self.attn(state, enc_out, mask)
            state = self._run_cell(tf.concat([emb, context], axis=-1), state)
        else:  # luong: run the RNN first, then attend with the new state
            state = self._run_cell(emb, state)
            context, weights = self.attn(state, enc_out, mask)
        att = self.combine(tf.concat([state, context], axis=-1))
        logits = self.out(self.drop(att, training=training))
        return logits, state, weights


class Seq2Seq(tf.keras.Model):
    def __init__(self, src_vocab_size, tgt_vocab_size, embed_dim=64, hidden_dim=128,
                 dropout=0.2, attention="bahdanau"):
        super().__init__()
        self.encoder = Encoder(src_vocab_size, embed_dim, hidden_dim, dropout, name="encoder")
        self.decoder = Decoder(tgt_vocab_size, embed_dim, hidden_dim, dropout, attention, name="decoder")

    def encode(self, src, training=False):
        mask = tf.not_equal(src, PAD_ID)
        enc_out, state = self.encoder(src, mask, training=training)
        return enc_out, state, mask

    def call(self, inputs, training=False):
        """Teacher forcing: the decoder reads the true previous word at every step."""
        src, tgt_in = inputs
        enc_out, state, mask = self.encode(src, training=training)
        logits = []
        for t in range(tgt_in.shape[1]):                        # static length from padding
            step_logits, state, _ = self.decoder.step(tgt_in[:, t], state, enc_out, mask, training=training)
            logits.append(step_logits)
        return tf.stack(logits, axis=1)                         # (B, T_tgt, V)


# ---------- inference helpers ----------

def _block_special(logits: np.ndarray) -> np.ndarray:
    """Never output <pad> or <start>."""
    logits = logits.copy()
    logits[..., PAD_ID] = -1e9
    logits[..., START_ID] = -1e9
    return logits


def greedy_decode(model: Seq2Seq, src_ids: list[int], max_len: int):
    """Pick the single most likely word at each step. Returns (token ids, attention matrix)."""
    enc_out, state, mask = model.encode(tf.constant([src_ids]))
    prev, out, attn = START_ID, [], []
    for _ in range(max_len):
        logits, state, w = model.decoder.step(tf.constant([prev]), state, enc_out, mask)
        nxt = int(np.argmax(_block_special(logits.numpy())[0]))
        attn.append(w.numpy()[0])
        if nxt == END_ID:
            break
        out.append(nxt)
        prev = nxt
    return out, np.array(attn)


def beam_search_decode(model: Seq2Seq, src_ids: list[int], beam: int, max_len: int) -> list[int]:
    """Keep the `beam` best partial sentences at each step. Scores are length-normalized."""
    enc_out, state, mask = model.encode(tf.constant([src_ids]))
    enc_out = tf.repeat(enc_out, beam, axis=0)
    mask = tf.repeat(mask, beam, axis=0)
    state = tf.repeat(state, beam, axis=0)

    seqs = [[] for _ in range(beam)]
    scores = np.array([0.0] + [-1e9] * (beam - 1))              # start with one live beam
    prev = tf.constant([START_ID] * beam)
    finished = []

    for _ in range(max_len):
        logits, state, _ = model.decoder.step(prev, state, enc_out, mask)
        logp = tf.nn.log_softmax(_block_special(logits.numpy()), axis=-1).numpy()
        vocab = logp.shape[1]
        cand = (scores[:, None] + logp).reshape(-1)
        order = np.argsort(-cand)[: beam * 2]

        new_seqs, new_scores, new_src, new_tok = [], [], [], []
        for idx in order:
            b, tok = divmod(int(idx), vocab)
            if tok == END_ID:
                finished.append((cand[idx] / (len(seqs[b]) + 1), seqs[b]))
                continue
            new_seqs.append(seqs[b] + [tok])
            new_scores.append(cand[idx])
            new_src.append(b)
            new_tok.append(tok)
            if len(new_seqs) == beam:
                break
        if not new_seqs:
            break
        seqs, scores = new_seqs, np.array(new_scores)
        state = tf.gather(state, new_src)
        prev = tf.constant(new_tok)
        if len(finished) >= beam:
            break

    if not finished:
        finished = [(scores[i] / max(1, len(seqs[i])), seqs[i]) for i in range(len(seqs))]
    return max(finished, key=lambda x: x[0])[1]


# ---------- save / load ----------

def build_model(model_cfg: dict) -> Seq2Seq:
    return Seq2Seq(model_cfg["src_vocab"], model_cfg["tgt_vocab"], model_cfg["embed_dim"],
                   model_cfg["hidden_dim"], model_cfg["dropout"], model_cfg["attention"])


def load_trained(artifact_dir: Path):
    """Load the trained model plus its vocabularies and config. Used by app.py and evaluate.py."""
    from data.preprocessing import Vocab
    cfg = json.loads((artifact_dir / "model_config.json").read_text(encoding="utf-8"))
    model = build_model(cfg)
    dummy_src = tf.zeros((1, cfg["max_src"]), dtype=tf.int32)
    dummy_tgt = tf.zeros((1, cfg["max_tgt"] - 1), dtype=tf.int32)
    model((dummy_src, dummy_tgt), training=False)               # build all layers before loading
    model.load_weights(artifact_dir / "seq2seq.weights.h5")
    src_vocab = Vocab.load(artifact_dir / "src_vocab.json")
    tgt_vocab = Vocab.load(artifact_dir / "tgt_vocab.json")
    return model, src_vocab, tgt_vocab, cfg
