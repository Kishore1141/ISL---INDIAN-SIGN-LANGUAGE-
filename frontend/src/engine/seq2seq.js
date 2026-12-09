// Browser inference for the trained ISL-to-English model. It mirrors model/seq2seq.py:
// BiGRU encoder, Bahdanau attention, GRU decoder, greedy and length-normalized beam search.
// Keras GRU equations with reset_after=True (the TF2 default), gate order [z, r, h].

export const PAD_ID = 0, UNK_ID = 1, START_ID = 2, END_ID = 3;

function decodeTensor(entry) {
  const bin = atob(entry.b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return { shape: entry.shape, data: new Float32Array(bytes.buffer) };
}

const sigmoid = (x) => 1 / (1 + Math.exp(-x));

// y = x @ W (+ b); W is (in, out) row-major as Keras stores it.
function dense(x, W, b, outDim) {
  const y = new Float64Array(outDim);
  for (let j = 0; j < outDim; j++) y[j] = b ? b[j] : 0;
  const inDim = x.length;
  for (let i = 0; i < inDim; i++) {
    const xi = x[i];
    if (xi === 0) continue;
    const row = i * outDim;
    for (let j = 0; j < outDim; j++) y[j] += xi * W[row + j];
  }
  return y;
}

export class Seq2SeqModel {
  constructor(json) {
    const w = {};
    for (const [name, entry] of Object.entries(json.weights)) w[name] = decodeTensor(entry);
    this.w = w;
    this.cfg = json.config;
    this.H = this.cfg.hidden_dim;
    this.srcItos = json.src_itos;
    this.tgtItos = json.tgt_itos;
    this.srcStoi = new Map(json.src_itos.map((t, i) => [t, i]));
    this.maxTgt = this.cfg.max_tgt;
  }

  // One GRU step (reset_after=True). cell = {kernel, recurrent, bias} tensors, x and h are arrays.
  gru(cell, x, h) {
    const H = this.H, H3 = 3 * H;
    const K = cell.kernel.data, R = cell.recurrent.data, B = cell.bias.data;
    const gi = dense(x, K, B.subarray(0, H3), H3);
    const gh = dense(h, R, B.subarray(H3, 2 * H3), H3);
    const out = new Float64Array(H);
    for (let j = 0; j < H; j++) {
      const z = sigmoid(gi[j] + gh[j]);
      const r = sigmoid(gi[H + j] + gh[H + j]);
      const hh = Math.tanh(gi[2 * H + j] + r * gh[2 * H + j]);
      out[j] = z * h[j] + (1 - z) * hh;
    }
    return out;
  }

  // Encoder: returns per-token outputs (n x 2H) and the initial decoder state (H).
  encode(srcIds) {
    const H = this.H, E = this.w["encoder/embedding/embeddings"].data, D = this.cfg.embed_dim;
    const n = srcIds.length;
    const xs = srcIds.map((id) => E.subarray(id * D, id * D + D));
    const fwd = [], bwd = new Array(n);
    let h = new Float64Array(H);
    for (let t = 0; t < n; t++) { h = this.gru(this.fwdCell(), xs[t], h); fwd.push(h); }
    h = new Float64Array(H);
    for (let t = n - 1; t >= 0; t--) { h = this.gru(this.bwdCell(), xs[t], h); bwd[t] = h; }
    const outputs = [];
    for (let t = 0; t < n; t++) {
      const o = new Float64Array(2 * H);
      o.set(fwd[t], 0); o.set(bwd[t], H);
      outputs.push(o);
    }
    const both = new Float64Array(2 * H);
    both.set(fwd[n - 1], 0); both.set(bwd[0], H);
    const proj = this.w["encoder/dense/kernel"].data, projB = this.w["encoder/dense/bias"].data;
    const state = dense(both, proj, projB, H).map(Math.tanh);
    return { outputs, state };
  }

  fwdCell() {
    return { kernel: this.w["encoder/bigru/forward_gru/gru_cell/kernel"], recurrent: this.w["encoder/bigru/forward_gru/gru_cell/recurrent_kernel"], bias: this.w["encoder/bigru/forward_gru/gru_cell/bias"] };
  }

  bwdCell() {
    return { kernel: this.w["encoder/bigru/backward_gru/gru_cell/kernel"], recurrent: this.w["encoder/bigru/backward_gru/gru_cell/recurrent_kernel"], bias: this.w["encoder/bigru/backward_gru/gru_cell/bias"] };
  }

  // One decoder step with Bahdanau attention (attends with the previous state, then runs the GRU).
  step(prevId, h, enc) {
    const H = this.H, D = this.cfg.embed_dim;
    const E = this.w["embedding_1/embeddings"].data;
    const emb = E.subarray(prevId * D, prevId * D + D);
    const W1 = this.w["bahdanau_attention/dense_1/kernel"].data;      // (2H, H), no bias
    const W2 = this.w["bahdanau_attention/dense_2/kernel"].data;      // (H, H)
    const W2b = this.w["bahdanau_attention/dense_2/bias"].data;
    const V = this.w["bahdanau_attention/dense_3/kernel"].data;       // (H, 1)
    const q = dense(h, W2, W2b, H);
    const scores = enc.outputs.map((s) => {
      const p = dense(s, W1, null, H);
      let score = 0;
      for (let j = 0; j < H; j++) score += V[j] * Math.tanh(p[j] + q[j]);
      return score;
    });
    const maxS = Math.max(...scores);
    const exps = scores.map((s) => Math.exp(s - maxS));
    const sum = exps.reduce((a, b) => a + b, 0);
    const weights = exps.map((e) => e / sum);
    const context = new Float64Array(2 * H);
    enc.outputs.forEach((s, t) => { for (let j = 0; j < 2 * H; j++) context[j] += weights[t] * s[j]; });

    const x = new Float64Array(D + 2 * H);
    x.set(emb, 0); x.set(context, D);
    const state = this.gru({ kernel: this.w["gru_cell/kernel"], recurrent: this.w["gru_cell/recurrent_kernel"], bias: this.w["gru_cell/bias"] }, x, h);

    const cat = new Float64Array(H + 2 * H);
    cat.set(state, 0); cat.set(context, H);
    const att = dense(cat, this.w["dense_4/kernel"].data, this.w["dense_4/bias"].data, H).map(Math.tanh);
    const logits = dense(att, this.w["dense_5/kernel"].data, this.w["dense_5/bias"].data, this.tgtItos.length);
    logits[PAD_ID] = -1e9; logits[START_ID] = -1e9;                   // never output <pad> or <start>
    return { logits, state, weights };
  }

  greedy(srcIds) {
    const enc = this.encode(srcIds);
    const maxLen = this.maxTgt - 1;
    let h = enc.state, prev = START_ID;
    const out = [], attn = [];
    for (let i = 0; i < maxLen; i++) {
      const r = this.step(prev, h, enc);
      h = r.state;
      let best = 0;
      for (let j = 1; j < r.logits.length; j++) if (r.logits[j] > r.logits[best]) best = j;
      attn.push(r.weights);
      if (best === END_ID) break;
      out.push(best);
      prev = best;
    }
    return { ids: out, attention: attn };
  }

  beam(srcIds, beamWidth) {
    const enc = this.encode(srcIds);
    const width = beamWidth;
    const maxLen = this.maxTgt - 1;
    let seqs = Array.from({ length: width }, () => []);
    let scores = Array.from({ length: width }, (_, i) => (i === 0 ? 0 : -1e9));
    let states = Array.from({ length: width }, () => enc.state);
    let prev = Array(width).fill(START_ID);
    const finished = [];

    for (let step = 0; step < maxLen; step++) {
      const results = states.map((h, b) => this.step(prev[b], h, enc));
      const logps = results.map((r) => logSoftmax(r.logits));
      const cand = [];
      for (let b = 0; b < width; b++) {
        for (let tok = 0; tok < logps[b].length; tok++) cand.push({ value: scores[b] + logps[b][tok], b, tok });
      }
      cand.sort((x, y) => y.value - x.value);
      const top = cand.slice(0, width * 2);

      const newSeqs = [], newScores = [], newSrc = [], newTok = [];
      for (const c of top) {
        if (c.tok === END_ID) {
          finished.push({ score: c.value / (seqs[c.b].length + 1), seq: seqs[c.b] });
          continue;
        }
        newSeqs.push([...seqs[c.b], c.tok]);
        newScores.push(c.value);
        newSrc.push(c.b);
        newTok.push(c.tok);
        if (newSeqs.length === width) break;
      }
      if (newSeqs.length === 0) break;
      seqs = newSeqs; scores = newScores;
      states = newSrc.map((b) => results[b].state);
      prev = newTok;
      if (finished.length >= width) break;
    }

    if (finished.length === 0) {
      for (let i = 0; i < seqs.length; i++) finished.push({ score: scores[i] / Math.max(1, seqs[i].length), seq: seqs[i] });
    }
    let best = finished[0];
    for (const f of finished) if (f.score > best.score) best = f;
    return best.seq;
  }
}

function logSoftmax(logits) {
  let max = -Infinity;
  for (const v of logits) if (v > max) max = v;
  let sum = 0;
  for (const v of logits) sum += Math.exp(v - max);
  const lse = max + Math.log(sum);
  return Array.from(logits, (v) => v - lse);
}
