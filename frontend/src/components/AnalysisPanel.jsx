import { motion } from "framer-motion";
import { Check, Loader2, X } from "lucide-react";
import { GlassCard, StatusPill } from "./ui.jsx";

// Shows what the upload analysis is really doing. Every number comes from the analysis itself.
export default function AnalysisPanel({ analysis: a, seconds }) {
  const pct = a.total ? Math.round((a.done / a.total) * 100) : a.stage === "done" ? 100 : 0;
  const order = ["opening", "loading-tracker", "tracking", "matching", "done"];
  const at = a.stage === "failed" ? Math.max(0, order.indexOf(a.failedAt || "tracking")) : order.indexOf(a.stage === "server" ? "tracking" : a.stage);
  const steps = [
    ["Open the video", a.duration ? `${a.duration.toFixed(1)} s, ${a.width || "?"}x${a.height || "?"}` : ""],
    ["Start hand tracking", ""],
    [`Track hands in the first ${seconds} seconds`, a.total ? `${a.done} of ${a.total} frames, hand in ${a.hands}` : ""],
    ["Match the sign", a.matched === "filename" ? "from the file name" : ""],
  ];
  const failed = a.stage === "failed";
  return (
    <GlassCard className="p-5" aria-labelledby="analysis-card">
      <div className="flex items-center justify-between gap-3">
        <h2 id="analysis-card" className="font-display text-lg font-bold">Video analysis</h2>
        <StatusPill tone={failed ? "warn" : a.stage === "done" ? "ok" : "info"}>{failed ? "Stopped" : a.stage === "done" ? "Done" : "Analyzing"}</StatusPill>
      </div>
      <p className="mt-1 truncate text-xs text-muted">{a.file}</p>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Analysis progress">
        <motion.div className="h-full rounded-full bg-gradient-to-r from-cyanx to-violetx" animate={{ width: `${a.stage === "server" ? 60 : pct}%` }} transition={{ ease: "easeOut", duration: 0.25 }} />
      </div>
      {a.stage === "server" ? <p className="mt-3 text-sm text-muted" role="status">The server is analysing the first {seconds} seconds.</p> : (
        <ol className="mt-4 space-y-2 text-sm">
          {steps.map(([label, detail], i) => {
            const done = i < at;
            const active = i === at && at < 4 && !failed;
            const stopped = failed && i === at;
            return (
              <li key={label} className="flex items-start gap-2">
                <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border border-white/15">
                  {done ? <Check size={12} className="text-emeraldx" aria-hidden="true" /> : active ? <Loader2 size={12} className="animate-spin text-cyanx" aria-hidden="true" /> : stopped ? <X size={12} className="text-amber-400" aria-hidden="true" /> : null}
                </span>
                <span className={done || active || stopped ? "" : "text-muted"}>{label}{detail ? <span className="text-muted"> · {detail}</span> : null}</span>
              </li>
            );
          })}
        </ol>
      )}
      {a.trackingNote ? <p className="mt-3 text-xs text-amber-300">Hand tracking could not run ({a.trackingNote}). The answer comes from the file name.</p> : null}
      {a.stage === "done" && a.done > 0 && !a.trackingNote ? <p className="mt-3 text-xs text-muted">Hand found in {a.hands} of {a.total} frames{a.hands < 4 ? ". That is too few to match a sign reliably." : "."}</p> : null}
    </GlassCard>
  );
}
