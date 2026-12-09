import { useEffect, useMemo, useRef, useState } from "react";
import { Download, Play, Search, Trash2 } from "lucide-react";
import { api, ApiError } from "../lib/api.js";
import { LANGUAGES } from "../lib/constants.js";
import { useSettings } from "../lib/settings.jsx";
import { Button, GlassCard, Notice, SectionHeading, StatusPill, Chip } from "../components/ui.jsx";

function formatTime(iso) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

export default function History() {
  const { settings } = useSettings();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [language, setLanguage] = useState("");
  const [replayId, setReplayId] = useState(null);
  const [audioUrl, setAudioUrl] = useState("");
  const [expanded, setExpanded] = useState({});
  const audioRef = useRef(null);

  // Debounce search so typing does not fire a request per key press.
  useEffect(() => {
    setLoading(true);
    const t = setTimeout(() => {
      api.history({ q, from, to, language, limit: 200 })
        .then((data) => { setItems(data.items || []); setError(""); })
        .catch((e) => setError(e.message))
        .finally(() => setLoading(false));
    }, 250);
    return () => clearTimeout(t);
  }, [q, from, to, language]);

  const languageLabel = useMemo(() => Object.fromEntries(LANGUAGES.map((l) => [l.code, l.label])), []);

  async function replay(item) {
    setReplayId(item.id);
    setError("");
    try {
      const data = await api.speech({ text: item.sentence, voice: settings.voice });
      setAudioUrl(data.url);
      requestAnimationFrame(() => audioRef.current?.play().catch(() => {}));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Replay failed.");
    } finally {
      setReplayId(null);
    }
  }

  async function remove(id) {
    if (!window.confirm("Delete this translation from history?")) return;
    try {
      await api.deleteHistory(id);
      setItems((list) => list.filter((i) => i.id !== id));
    } catch (e) {
      setError(e.message);
    }
  }

  async function clearAll() {
    if (!window.confirm("Delete all saved translations? This cannot be undone.")) return;
    try {
      await api.clearHistory();
      setItems([]);
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <div className="space-y-6">
      <SectionHeading eyebrow="Translation history" title="Your saved translations" subtitle={import.meta.env.VITE_STANDALONE ? "Stored in this browser only. Search, filter, or export. Replay needs the Python server." : "Stored on this server in a local database. Search, filter, replay audio, or export."} />

      <GlassCard className="p-4 sm:p-5">
        <div className="grid gap-3 md:grid-cols-[2fr_1fr_1fr_1fr]">
          <label className="relative block">
            <span className="sr-only">Search translations</span>
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search glosses or sentences" className="focus-ring w-full rounded-xl border border-slate-500/30 bg-white/5 py-2.5 pl-9 pr-3 text-sm" />
          </label>
          <label className="text-xs text-muted">From
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="focus-ring mt-1 w-full rounded-xl border border-slate-500/30 bg-white/5 px-3 py-2 text-sm text-slate-100" />
          </label>
          <label className="text-xs text-muted">To
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="focus-ring mt-1 w-full rounded-xl border border-slate-500/30 bg-white/5 px-3 py-2 text-sm text-slate-100" />
          </label>
          <label className="text-xs text-muted">Language
            <select value={language} onChange={(e) => setLanguage(e.target.value)} className="focus-ring mt-1 w-full rounded-xl border border-slate-500/30 bg-white/5 px-3 py-2 text-sm text-slate-100">
              <option value="" className="text-black">All languages</option>
              {LANGUAGES.filter((l) => l.available).map((l) => <option key={l.code} value={l.code} className="text-black">{l.label}</option>)}
            </select>
          </label>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <a href={api.exportUrl("json")} download><Button variant="secondary" size="sm" icon={Download}>Export JSON</Button></a>
          <a href={api.exportUrl("csv")} download><Button variant="secondary" size="sm" icon={Download}>Export CSV</Button></a>
          <Button variant="danger" size="sm" icon={Trash2} onClick={clearAll} disabled={!items.length} className="ml-auto">Clear history</Button>
        </div>
      </GlassCard>

      {error ? <Notice tone="error" title="History problem">{error}</Notice> : null}
      <p className="text-sm text-muted" aria-live="polite">{loading ? "Loading..." : `${items.length} translation${items.length === 1 ? "" : "s"}`}</p>

      {!loading && !items.length && !error ? (
        <GlassCard className="p-8 text-center">
          <p className="font-display text-lg font-bold">No translations yet</p>
          <p className="mt-2 text-sm text-muted">Translate a sentence in the Live Translator and it will appear here.</p>
        </GlassCard>
      ) : null}

      <ul className="grid gap-4 md:grid-cols-2">
        {items.map((item) => (
          <li key={item.id}>
            <GlassCard className="h-full p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <time dateTime={item.created_at} className="text-xs text-muted">{formatTime(item.created_at)}</time>
                <StatusPill tone="info">{languageLabel[item.language] || item.language}</StatusPill>
              </div>
              <p className="mt-3 font-display text-lg font-bold leading-snug">{item.sentence}</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {(item.tokens || item.gloss.split(/\s+/)).map((g, i) => <Chip key={i} className="text-xs">{g}</Chip>)}
              </div>
              {expanded[item.id] ? (
                <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs text-muted">
                  <dt>Gloss</dt><dd className="font-mono text-slate-300">{item.gloss}</dd>
                  <dt>Decoding</dt><dd>{item.decoding}</dd>
                  <dt>Unknown signs</dt><dd>{item.oov?.length ? item.oov.join(", ") : "none"}</dd>
                </dl>
              ) : null}
              <div className="mt-4 flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" icon={Play} onClick={() => replay(item)} disabled={replayId === item.id}>
                  {replayId === item.id ? "Preparing..." : "Replay audio"}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setExpanded((e) => ({ ...e, [item.id]: !e[item.id] }))} aria-expanded={!!expanded[item.id]}>
                  {expanded[item.id] ? "Hide details" : "View details"}
                </Button>
                <Button size="sm" variant="danger" icon={Trash2} onClick={() => remove(item.id)} aria-label={`Delete translation: ${item.sentence}`}>Delete</Button>
              </div>
            </GlassCard>
          </li>
        ))}
      </ul>

      <audio ref={audioRef} src={audioUrl || undefined} preload="none" />
    </div>
  );
}
