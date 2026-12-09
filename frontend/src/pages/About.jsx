import { useEffect, useState } from "react";
import { api } from "../lib/api.js";
import { Reveal, GlassCard, SectionHeading, StatusPill, Notice } from "../components/ui.jsx";

const TECH = [
  { name: "Python", status: ["ok", "Used"], note: "Backend, training and evaluation" },
  { name: "TensorFlow / Keras", status: ["ok", "Used"], note: "Seq2seq model with attention" },
  { name: "NLTK", status: ["ok", "Used"], note: "Tokenization" },
  { name: "sacreBLEU", status: ["ok", "Used"], note: "BLEU evaluation" },
  { name: "gTTS / pyttsx3", status: ["ok", "Used"], note: "Text-to-speech with offline fallback" },
  { name: "Flask REST API", status: ["ok", "Used"], note: "All endpoints, history database" },
  { name: "MediaPipe", status: ["info", "Browser hand tracking"], note: "Hand landmarks in the live camera view" },
  { name: "OpenCV", status: ["ok", "Used"], note: "Reads frames from your clips for hand and face tracking" },
  { name: "React, Tailwind, Framer Motion", status: ["ok", "Used"], note: "This interface" },
];

const ARCH = [
  ["ISL video input", "info", "Camera or uploaded video"],
  ["Video frame processing", "info", "Browser camera frames"],
  ["Hand landmark extraction", "info", "MediaPipe, in the browser"],
  ["Sign recognition model", "info", "Experimental: matches your filed clips (DTW)"],
  ["Recognized gloss sequence", "info", "One sign per capture, sent to the Text page"],
  ["Seq2seq encoder (BiGRU)", "ok", "Trained"],
  ["Bahdanau / Luong attention", "ok", "Trained, measured per word"],
  ["Decoder (GRU)", "ok", "Trained"],
  ["Grammatically correct sentence", "ok", "Generated"],
  ["Text-to-speech", "ok", "gTTS, pyttsx3 fallback"],
  ["Spoken output", "ok", "Cached audio file"],
];

export default function About() {
  const [metrics, setMetrics] = useState(null);
  const [metricsError, setMetricsError] = useState("");

  useEffect(() => {
    api.metrics().then(setMetrics).catch((e) => setMetricsError(e.message));
  }, []);

  return (
    <div className="space-y-12">
      <SectionHeading eyebrow="About ISL" title="Indian Sign Language and this project" subtitle="An academic and accessibility project. It is written for a general audience and for evaluation." />

      <section aria-labelledby="problem" className="grid gap-5 md:grid-cols-2">
        <Reveal><GlassCard className="h-full p-6">
          <h2 id="problem" className="font-display text-xl font-bold">Problem statement</h2>
          <p className="mt-3 leading-relaxed text-muted">Deaf and hard-of-hearing individuals who communicate through Indian Sign Language often face communication barriers when interacting with people unfamiliar with ISL.</p>
        </GlassCard></Reveal>
        <Reveal delay={0.08}><GlassCard className="h-full p-6">
          <h2 className="font-display text-xl font-bold">Proposed solution</h2>
          <p className="mt-3 leading-relaxed text-muted">ISL-Voice uses computer vision, deep learning, sequence modeling, and speech synthesis to convert recognized sign glosses into meaningful sentences and spoken output.</p>
        </GlassCard></Reveal>
      </section>

      <section aria-labelledby="tech">
        <h2 id="tech" className="font-display text-2xl font-bold">Core technologies</h2>
        <p className="mt-2 text-sm text-muted">Each item shows what is in this build.</p>
        <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {TECH.map((t) => (
            <li key={t.name}><GlassCard className="flex h-full flex-col gap-2 p-4">
              <div className="flex items-center justify-between gap-2"><p className="font-semibold">{t.name}</p><StatusPill tone={t.status[0]}>{t.status[1]}</StatusPill></div>
              <p className="text-sm text-muted">{t.note}</p>
            </GlassCard></li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="arch">
        <h2 id="arch" className="font-display text-2xl font-bold">Model architecture</h2>
        <p className="mt-2 text-sm text-muted">The flow from sign to speech. Each step shows its current status.</p>
        <ol className="mt-6 mx-auto max-w-2xl space-y-2">
          {ARCH.map(([label, tone, note], i) => (
            <Reveal as="li" key={label} delay={i * 0.03}>
              <div className="flex items-center gap-4">
                <div className="flex flex-col items-center">
                  <span className={`h-3 w-3 rounded-full ${tone === "ok" ? "bg-emeraldx" : tone === "warn" ? "bg-amber-400" : "bg-cyanx"}`} aria-hidden="true" />
                  {i < ARCH.length - 1 ? <span className="h-8 w-px bg-gradient-to-b from-cyanx/60 to-violetx/20" aria-hidden="true" /> : null}
                </div>
                <GlassCard className="flex-1 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold">{label}</p>
                    <StatusPill tone={tone}>{note}</StatusPill>
                  </div>
                </GlassCard>
              </div>
            </Reveal>
          ))}
        </ol>
      </section>

      <section aria-labelledby="bleu">
        <h2 id="bleu" className="font-display text-2xl font-bold">BLEU evaluation</h2>
        <p className="mt-3 max-w-3xl leading-relaxed text-muted">
          BLEU compares each generated sentence with one or more reference translations. It counts how many word sequences of length 1 to 4 in the generated sentence also appear in the reference, then applies a brevity penalty for sentences that are too short. A higher score means closer overlap. BLEU does not measure meaning, so exact-match rate and manual checks are reported too.
        </p>
        <p className="mt-3 max-w-3xl text-sm text-muted">Scores below come from the held-out test split (100 pairs, never used in training), computed with sacreBLEU.</p>
        <div className="mt-6">
          {metricsError ? <Notice tone="warn" title="Results not available">{metricsError}. Run the evaluation script to create them.</Notice> : null}
          {metrics ? (
            <div className="grid gap-4 sm:grid-cols-3">
              <GlassCard className="p-5"><p className="text-xs uppercase tracking-wider text-muted">Corpus BLEU (beam {metrics.beam_width})</p><p className="mt-2 font-display text-3xl font-extrabold text-gradient">{metrics.corpus_bleu.beam}</p></GlassCard>
              <GlassCard className="p-5"><p className="text-xs uppercase tracking-wider text-muted">Corpus BLEU (greedy)</p><p className="mt-2 font-display text-3xl font-extrabold">{metrics.corpus_bleu.greedy}</p></GlassCard>
              <GlassCard className="p-5"><p className="text-xs uppercase tracking-wider text-muted">Exact match (beam)</p><p className="mt-2 font-display text-3xl font-extrabold">{metrics.exact_match_beam_pct}%</p><p className="mt-1 text-xs text-muted">of {metrics.test_size} test sentences</p></GlassCard>
            </div>
          ) : !metricsError ? <p className="text-sm text-muted">Loading results...</p> : null}
          {metrics?.attention_comparison ? (
            <div className="mt-6 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <caption className="mb-2 text-left text-muted">Attention comparison on the same split and seed</caption>
                <thead><tr className="text-muted"><th scope="col" className="py-2">Attention</th><th scope="col">BLEU (beam)</th><th scope="col">Exact match</th><th scope="col">Epochs</th></tr></thead>
                <tbody>
                  {metrics.attention_comparison.results.map((r) => (
                    <tr key={r.attention} className="border-t border-white/10"><td className="py-2 capitalize">{r.attention}</td><td>{r.corpus_bleu_beam}</td><td>{r.exact_match_beam_pct}%</td><td>{r.epochs_run}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </div>
        <Notice tone="warn"><span className="block">Limits: the dataset is small and template-heavy, and the split is random. These scores may be higher than performance on new sentences. Rare sign patterns are a known weakness.</span></Notice>
      </section>
    </div>
  );
}
