import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Captions, History, Info, Languages, Video } from "lucide-react";
import { GlassCard, Notice, SectionHeading, StatusPill, Button } from "../components/ui.jsx";
import { api } from "../lib/api.js";

function Stat({ label, value, hint }) {
  return (
    <GlassCard className="p-5">
      <p className="text-xs uppercase tracking-wider text-muted">{label}</p>
      <p className="mt-2 font-display text-3xl font-extrabold text-gradient">{value}</p>
      {hint ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
    </GlassCard>
  );
}

const QUICK = [
  { to: "/text", label: "Text translation", desc: "Type glosses, get an English sentence.", icon: Languages },
  { to: "/video", label: "Video translation", desc: "Capture or upload a sign video.", icon: Video },
  { to: "/history", label: "History", desc: "Review, search and export saved translations.", icon: History },
  { to: "/about", label: "About ISL", desc: "Model results and how the system works.", icon: Info },
];

export default function Dashboard() {
  const [health, setHealth] = useState(null);
  const [metrics, setMetrics] = useState(null);
  const [items, setItems] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.allSettled([api.health(), api.metrics(), api.history({ limit: 1000 })]).then(([h, m, hist]) => {
      if (h.status === "fulfilled") setHealth(h.value); else setError(h.reason?.message || "Status unavailable.");
      if (m.status === "fulfilled") setMetrics(m.value);
      if (hist.status === "fulfilled") setItems(hist.value.items); else setItems([]);
    });
  }, []);

  const recognitionReady = health?.recognition === "available";
  const recognitionExperimental = health?.recognition === "experimental";
  const recent = (items || []).slice(0, 5);

  return (
    <div className="space-y-8">
      <SectionHeading
        eyebrow="Dashboard"
        title="Your ISL-Voice overview"
        subtitle="Translation status, model results, saved work, and what still needs training."
      />

      {error ? <Notice tone="error" title="Status unavailable">{error}</Notice> : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Saved translations" value={items ? items.length : "..."} hint="In your history" />
        <Stat
          label="Recognition"
          value={health ? (recognitionReady ? "Ready" : health.recognition === "experimental" ? "Experimental" : "Not trained") : "..."}
          hint={health?.recognition === "experimental" ? "Trained on a few clips per sign" : "Needs labelled sign videos"}
        />
        <Stat
          label="Test BLEU (beam)"
          value={metrics ? metrics.corpus_bleu.beam : "..."}
          hint={metrics ? `${metrics.test_size} held-out sentences` : "Run the evaluation to see this"}
        />
        <Stat
          label="Exact match"
          value={metrics ? `${metrics.exact_match_beam_pct}%` : "..."}
          hint="Share of test sentences matched word for word"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
        <GlassCard className="p-6" aria-labelledby="quick-title">
          <div className="flex items-center justify-between gap-3">
            <h2 id="quick-title" className="font-display text-lg font-bold">Quick actions</h2>
            <StatusPill tone={health?.model_loaded ? "ok" : "warn"}>{health?.model_loaded ? "Model loaded" : "Model not loaded"}</StatusPill>
          </div>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {QUICK.map(({ to, label, desc, icon: Icon }) => (
              <Link key={to} to={to} className="focus-ring glass group rounded-xl p-4 transition hover:border-cyanx/40">
                <Icon size={20} className="text-cyanx" aria-hidden="true" />
                <p className="mt-3 font-semibold text-slate-100">{label}</p>
                <p className="mt-1 text-xs text-muted">{desc}</p>
              </Link>
            ))}
          </div>
        </GlassCard>

        <GlassCard className="p-6" aria-labelledby="training-title">
          <div className="flex items-center justify-between gap-3">
            <h2 id="training-title" className="font-display text-lg font-bold">Training status</h2>
            <Captions size={18} className="text-cyanx" aria-hidden="true" />
          </div>
          <ul className="mt-4 space-y-3 text-sm">
            <li className="flex items-start justify-between gap-3">
              <span className="text-slate-300">Text model (gloss to English)</span>
              <StatusPill tone="ok">Trained</StatusPill>
            </li>
            <li className="flex items-start justify-between gap-3">
              <span className="text-slate-300">Video recognizer (video to gloss)</span>
              <StatusPill tone={recognitionReady ? "ok" : recognitionExperimental ? "info" : "warn"}>{recognitionReady ? "Trained" : recognitionExperimental ? "Experimental" : "Waiting for videos"}</StatusPill>
            </li>
            <li className="flex items-start justify-between gap-3">
              <span className="text-slate-300">Spoken output</span>
              <StatusPill tone="info">{health?.speech ? "Server (gTTS)" : "..."}</StatusPill>
            </li>
            <li className="flex items-start justify-between gap-3">
              <span className="text-slate-300">Languages</span>
              <StatusPill tone="neutral">{health ? `${health.languages_available.length} connected` : "..."}</StatusPill>
            </li>
          </ul>
          <p className="mt-5 text-xs text-muted">{recognitionReady ? "Video recognition is trained." : recognitionExperimental ? "Video recognition is experimental: it matches against one clip per sign, so answers can be wrong. No accuracy figure has been measured yet." : "Video recognition needs labelled clips. Until it is trained, video requests say so and no glosses are invented."}</p>
        </GlassCard>
      </div>

      <GlassCard className="p-6" aria-labelledby="recent-title">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="recent-title" className="font-display text-lg font-bold">Recent translations</h2>
          <Link to="/history"><Button variant="secondary" size="sm">View all</Button></Link>
        </div>
        {recent.length ? (
          <ul className="mt-4 divide-y divide-white/5">
            {recent.map((item) => (
              <li key={item.id} className="py-3">
                <p className="font-mono text-xs text-cyanx">{item.gloss}</p>
                <p className="mt-1 text-slate-100">{item.sentence}</p>
                <p className="mt-1 text-xs text-muted">{new Date(item.created_at).toLocaleString()}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 text-sm text-muted">No translations yet. Try the Text page.</p>
        )}
      </GlassCard>
    </div>
  );
}
