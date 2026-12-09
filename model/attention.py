"""Attention mechanisms for the ISL-Voice decoder.

Viva summary
------------
At each output step the decoder asks: "which gloss signs matter most for the English word I am about to write?"
Attention answers with a set of weights over the encoder states (one weight per gloss token, summing to 1).
The context vector is the weighted sum of encoder states. The weights are also what the heatmap shows.

Bahdanau (additive):  score(h, s_j) = v^T tanh(W1 s_j + W2 h)
    h   = decoder state from the previous step (the RNN has not run yet for this step)
    s_j = encoder output for gloss token j
Luong (general, multiplicative):  score(h, s_j) = h^T W s_j
    h   = decoder state AFTER the RNN has consumed the previous word

Both return:
    context  (batch, enc_dim)    weighted sum of encoder states
    weights  (batch, src_len)    attention distribution, padding gets weight 0
"""
import tensorflow as tf


class BahdanauAttention(tf.keras.layers.Layer):
    def __init__(self, units: int, **kwargs):
        super().__init__(**kwargs)
        self.W1 = tf.keras.layers.Dense(units, use_bias=False)   # projects encoder states
        self.W2 = tf.keras.layers.Dense(units, use_bias=True)    # projects decoder state
        self.v = tf.keras.layers.Dense(1, use_bias=False)

    def call(self, query, values, mask):
        # query: (B, Hd), values: (B, T, He), mask: (B, T) bool
        score = self.v(tf.nn.tanh(self.W1(values) + self.W2(query)[:, None, :]))  # (B, T, 1)
        score = tf.squeeze(score, -1)
        score = tf.where(mask, score, tf.fill(tf.shape(score), -1e9))              # ignore padding
        weights = tf.nn.softmax(score, axis=-1)
        context = tf.reduce_sum(weights[:, :, None] * values, axis=1)
        return context, weights


class LuongAttention(tf.keras.layers.Layer):
    def __init__(self, units: int, **kwargs):
        super().__init__(**kwargs)
        self.W = tf.keras.layers.Dense(units, use_bias=False)    # maps encoder states to decoder size

    def call(self, query, values, mask):
        keys = self.W(values)                                    # (B, T, Hd)
        score = tf.squeeze(tf.matmul(keys, query[:, :, None]), -1)  # (B, T)
        score = tf.where(mask, score, tf.fill(tf.shape(score), -1e9))
        weights = tf.nn.softmax(score, axis=-1)
        context = tf.reduce_sum(weights[:, :, None] * values, axis=1)
        return context, weights


def build_attention(kind: str, units: int) -> tf.keras.layers.Layer:
    kind = kind.lower()
    if kind == "bahdanau":
        return BahdanauAttention(units, name="bahdanau_attention")
    if kind == "luong":
        return LuongAttention(units, name="luong_attention")
    raise ValueError(f"Unknown attention '{kind}'. Use 'bahdanau' or 'luong' (config.ATTENTION).")
