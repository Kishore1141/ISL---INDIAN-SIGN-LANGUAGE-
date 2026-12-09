import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { Copy, Pencil, RefreshCw, Check } from "lucide-react";
import GlossInput from "../components/GlossInput.jsx";
import AttentionPanel from "../components/AttentionPanel.jsx";
import Pipeline from "../components/Pipeline.jsx";
import { Button, GlassCard, Notice, StatusPill, Chip } from "../components/ui.jsx";
import { api, ApiError } from "../lib/api.js";

import { useSettings } from "../lib/settings.jsx";


function Skeleton() {
  return (
    <div className="space-y-3" aria-hidden="true">
      <div className="h-7 w-3/4 animate-pulse rounded-lg bg-white/10" />
      <div className="h-7 w-1/2 animate-pulse rounded-lg bg-white/10" />
    </div>
  );
}

export default function TextTranslator() {
  const { settings, update } = useSettings();
  const location = useLocation();
  const reduce = useReducedMotion();

  const [gloss, setGloss] = useState(location.state?.gloss || "");
  const [result, setResult] = useState(null); // {sentence, tokens, oov, suggestions, attention, decoding}
  const [sentence, setSentence] = useState("");
  const [editing, setEditing] = useState(false);
  const [editText, setEditText] = useState("");
  const [copied, setCopied] = useState(false);
  const [wantAttention, setWantAttention] = useState(true);
  const [phase, setPhase] = useState("idle"); // idle | translating | speaking
  const [error, setError] = useState("");
  const [audioUrl, setAudioUrl] = useState("");
  const [saved, setSaved] = useState("");

  const busy = phase !== "idle";

  async function translate(glossText = gloss, { decoding } = {}) {
    const text = glossText.trim();
    if (!text) {
      setError("Type or tap at least one gloss first.");
      return;
    }
    setError("");
    setSaved("");
    setPhase("translating");
    setAudioUrl("");
    try {
      const useAttention = wantAttention;
      const data = await api.translate({
        gloss: text,
        attention: useAttention,
        decoding: decoding || (useAttention ? "greedy" : "beam"),
        beam_width: 3,
      });
      setResult({ ...data, decoding: data.decoding });
      setSentence(data.sentence);
      setEditing(false);
      if (settings.saveHistory && data.sentence) {
        try {
          await api.saveHistory({
            gloss: text,
            sentence: data.sentence,
            tokens: data.tokens,
            oov: data.oov,
            language: settings.language,
            decoding: data.decoding,
          });
          setSaved("Saved to history.");
        } catch (e) {
          setSaved("Translation ready, but history could not be saved: " + e.message);
        }
      }
      if (settings.autoplay) speak(data.sentence);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Translation failed. Try again.");
      setResult(null);
    } finally {
      setPhase("idle");
    }
  }

  async function speak(text = sentence) {
    if (!text) return;
    setError("");
    setPhase("speaking");
    try {
      const data = await api.speech({ text, voice: settings.voice });
      setAudioUrl(data.url);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Speech failed. Try again.");
    } finally {
      setPhase("idle");
    }
  }

  function copyText() {
    navigator.clipboard?.writeText(sentence).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }).catch(() => setError("Copy is not available here. Select the text and copy it."));
  }

  // Glosses sent from the video page arrive in location.state and are translated automatically.
  useEffect(() => {
    if (location.state?.gloss) translate(location.state.gloss);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const glossTokens = result?.tokens || [];
  const hasAttention = !!result?.attention;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-jakarta text-xs font-semibold uppercase tracking-[.2em] text-cyanx">Text translation</p>
          <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight sm:text-4xl">Gloss to English</h1>
          <p className="mt-2 max-w-2xl text-muted">Type or tap the sign glosses. Get a grammatical English sentence, its audio, and the model's attention. For camera or uploaded video, use the Video page.</p>
        </div>
        <StatusPill tone="ok">Model: loaded</StatusPill>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.05fr_1fr]">
        {/* Left: input and summary */}
        <div className="space-y-5">
          <GlassCard className="p-5" aria-labelledby="input-card">
            <h2 id="input-card" className="font-display text-lg font-bold">Your signs</h2>
            <p className="mt-2 text-sm text-muted">Enter the glosses in signing order. Each gloss is one sign, written in capitals, for example ME SCHOOL GO.</p>
            <div className="mt-5">
              <GlossInput value={gloss} onChange={setGloss} onSubmit={() => translate()} disabled={busy} />
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Button onClick={() => translate()} disabled={busy || !gloss.trim()}>Translate glosses</Button>
              <label className="flex items-center gap-2 text-sm text-muted">
                <input type="checkbox" checked={wantAttention} onChange={(e) => setWantAttention(e.target.checked)} className="h-4 w-4 accent-cyan-400" />
                Show attention weights (greedy decoding)
              </label>
            </div>
          </GlassCard>
          {error ? <Notice tone={import.meta.env.VITE_STANDALONE ? "info" : "error"} title={import.meta.env.VITE_STANDALONE ? "Server not included" : "Something went wrong"}>{error}</Notice> : null}
        </div>

        {/* Right: output cards */}
        <div className="space-y-5">

          {/* Card 1: glosses */}
          <GlassCard className="p-5" aria-labelledby="gloss-card">
            <div className="flex items-center justify-between gap-3">
              <h2 id="gloss-card" className="font-display text-lg font-bold">Recognized ISL Glosses</h2>
              <StatusPill tone={glossTokens.length ? "ok" : "neutral"}>{glossTokens.length || 0} tokens</StatusPill>
            </div>
            <div className="mt-4 flex min-h-[44px] flex-wrap gap-2" aria-live="polite">
              {glossTokens.length ? glossTokens.map((g, i) => (
                <motion.span
                  key={`${g}-${i}`}
                  initial={reduce ? false : { opacity: 0, scale: 0.85 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: i * 0.06 }}
                  className={`inline-flex items-center rounded-lg border px-3 py-1.5 font-mono text-sm ${result?.oov?.includes(g) ? "border-red-400/40 bg-red-500/15 text-red-300" : "border-cyanx/25 bg-cyanx/10 text-cyanx"}`}
                >
                  {g}
                </motion.span>
              )) : <p className="text-sm text-muted">No glosses yet. Type or tap glosses below.</p>}
            </div>
            {result?.oov?.length ? (
              <div className="mt-4 rounded-xl border border-red-400/30 bg-red-500/10 p-3 text-sm">
                <p className="font-semibold text-red-200">Unknown sign{result.oov.length > 1 ? "s" : ""}: {result.oov.join(", ")}</p>
                <p className="mt-1 text-slate-300">These are not in the vocabulary, so the model treats them as unknown.</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {result.oov.flatMap((t) => (result.suggestions?.[t] || []).map((s) => (
                    <button
                      key={`${t}-${s}`}
                      type="button"
                      onClick={() => { const next = gloss.split(/\s+/).map((x) => (x.toUpperCase() === t ? s : x)).join(" "); setGloss(next); translate(next); }}
                      className="focus-ring rounded-lg border border-white/15 px-2.5 py-1 font-mono text-xs hover:border-cyanx/50"
                    >
                      Use {s}
                    </button>
                  )))}
                </div>
              </div>
            ) : null}
          </GlassCard>

          {/* Card 2: sentence */}
          <GlassCard className="p-5" aria-labelledby="sentence-card">
            <div className="flex items-center justify-between gap-3">
              <h2 id="sentence-card" className="font-display text-lg font-bold">Natural Language Translation</h2>
              {result ? <StatusPill tone="info">{result.decoding === "greedy" ? "Greedy" : `Beam ${result.beam_width || 3}`}</StatusPill> : null}
            </div>
            <div className="mt-4 min-h-[88px]" aria-live="polite" aria-busy={phase === "translating"}>
              {phase === "translating" ? <Skeleton /> : null}
              {phase !== "translating" && sentence && !editing ? (
                <p lang="en" className="font-display text-2xl font-bold leading-snug sm:text-3xl">{sentence}</p>
              ) : null}
              {phase !== "translating" && editing ? (
                <div>
                  <label htmlFor="edit-sentence" className="sr-only">Edit translated sentence</label>
                  <textarea
                    id="edit-sentence"
                    value={editText}
                    onChange={(e) => setEditText(e.target.value)}
                    rows={3}
                    className="focus-ring w-full rounded-xl border border-slate-500/30 bg-white/5 p-3 font-display text-xl"
                  />
                  <div className="mt-2 flex gap-2">
                    <Button size="sm" onClick={() => { setSentence(editText.trim()); setEditing(false); }} disabled={!editText.trim()}>Save edit</Button>
                    <Button size="sm" variant="secondary" onClick={() => setEditing(false)}>Cancel</Button>
                  </div>
                </div>
              ) : null}
              {phase !== "translating" && !sentence && !editing ? (
                <p className="text-muted">The English sentence will appear here.</p>
              ) : null}
            </div>
            {result?.sentence ? <p className="mt-3 text-xs text-muted" role="note">{saved}</p> : null}
            <div className="mt-4 flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" icon={copied ? Check : Copy} onClick={copyText} disabled={!sentence}>{copied ? "Copied" : "Copy text"}</Button>
              <Button variant="secondary" size="sm" icon={Pencil} onClick={() => { setEditText(sentence); setEditing(true); }} disabled={!sentence || editing}>Edit text</Button>
              <Button variant="secondary" size="sm" icon={RefreshCw} onClick={() => translate(gloss, { decoding: result?.decoding === "greedy" ? "beam" : "greedy" })} disabled={!gloss.trim() || busy}>
                Regenerate
              </Button>
            </div>
            <p className="mt-3 text-xs text-muted">No confidence score is shown, because the backend does not provide one.</p>
          </GlassCard>
        </div>
      </div>

      {/* Pipeline and attention */}
      <Pipeline
        videoActive={false}
        glossCount={glossTokens.length}
        hasSentence={!!sentence}
        audioReady={!!audioUrl}
        hasAttention={hasAttention}
      />
      <GlassCard className="p-5 sm:p-6" aria-labelledby="attention-title">
        <h2 id="attention-title" className="sr-only">Attention visualization</h2>
        <AttentionPanel attention={result?.attention} />
        {glossTokens.length ? <div className="mt-4 flex flex-wrap gap-2 text-xs text-muted">Source signs: {glossTokens.map((t, i) => <Chip key={i} className="text-xs">{t}</Chip>)}</div> : null}
      </GlassCard>
    </div>
  );
}
