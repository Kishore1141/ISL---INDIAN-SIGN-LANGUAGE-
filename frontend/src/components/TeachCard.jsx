import { useRef, useState } from "react";
import { GraduationCap, Trash2, Upload } from "lucide-react";
import { Button, GlassCard, Notice, StatusPill } from "./ui.jsx";
import { clearTaught, taughtSigns, teach } from "../engine/recognizer.js";
import { landmarksFromVideoFile } from "../lib/videoLandmarks.js";
import { glossFromFilename, plainEnglish } from "../lib/english.js";

// Lets the page learn from its own hand tracker: fix a wrong answer, or teach signs from video files.
export default function TeachCard({ signs, lastFrames, onChanged }) {
  const [choice, setChoice] = useState("");
  const [msg, setMsg] = useState(null);       // { tone, text }
  const [progress, setProgress] = useState(null);
  const [count, setCount] = useState(() => taughtSigns().length);
  const fileRef = useRef(null);
  const known = new Set(signs.map((g) => g.gloss));

  function refresh() { setCount(taughtSigns().length); onChanged?.(); }

  function saveLast() {
    try {
      teach(lastFrames, choice);
      setMsg({ tone: "info", text: `Saved. This capture is now taught as ${plainEnglish(signs.find((g) => g.gloss === choice)?.english || choice)}. Upload or capture it again to check.` });
      refresh();
    } catch (err) {
      setMsg({ tone: "error", text: err.message });
    }
  }

  async function teachFiles(files) {
    const list = [...files];
    let done = 0, skipped = [], failed = [];
    for (let i = 0; i < list.length; i++) {
      const f = list[i];
      setProgress(`Learning ${i + 1} of ${list.length}: ${f.name}`);
      const gloss = glossFromFilename(f.name, known);
      if (!gloss) { skipped.push(f.name); continue; }
      try {
        teach(await landmarksFromVideoFile(f), gloss);
        done++;
      } catch (err) {
        failed.push(`${f.name} (${err.message})`);
        if (err.status === 507 || /track|download/i.test(err.message)) break;
      }
    }
    setProgress(null);
    refresh();
    const parts = [`Learned ${done} clip${done === 1 ? "" : "s"}.`];
    if (skipped.length) parts.push(`${skipped.length} skipped: the file name did not match a sign.`);
    if (failed.length) parts.push(`${failed.length} failed. First problem: ${failed[0]}`);
    setMsg({ tone: failed.length ? "error" : "info", text: parts.join(" ") });
    if (fileRef.current) fileRef.current.value = "";
  }

  return (
    <GlassCard className="p-5" aria-labelledby="teach-card">
      <div className="flex items-center justify-between gap-3">
        <h2 id="teach-card" className="flex items-center gap-2 font-display text-lg font-bold"><GraduationCap size={18} className="text-cyanx" aria-hidden="true" /> Teach the site</h2>
        <StatusPill tone={count ? "ok" : "neutral"}>{count} taught</StatusPill>
      </div>
      <p className="mt-2 text-sm text-muted">
        Got a wrong answer? Choose the right sign for the last capture and save it. The site learns from your browser's own hand tracking, so it matches better next time.
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <select value={choice} onChange={(e) => setChoice(e.target.value)} aria-label="Correct sign"
          className="focus-ring min-h-[44px] min-w-[180px] flex-1 rounded-xl border border-white/10 bg-navy-800 px-3 text-sm">
          <option value="">Choose the correct sign</option>
          {signs.map((g) => <option key={g.gloss} value={g.gloss}>{plainEnglish(g.english)}</option>)}
        </select>
        <Button icon={GraduationCap} disabled={!choice || !lastFrames} onClick={saveLast}>Save as this sign</Button>
      </div>
      {!lastFrames ? <p className="mt-2 text-xs text-muted">Capture or upload a sign first.</p> : null}

      <div className="mt-5 border-t border-white/10 pt-4">
        <p className="text-sm font-semibold">Teach from video files</p>
        <p className="mt-1 text-xs text-muted">Pick many clips at once. Names such as isl-word-act.mp4 or act.mp4 are matched to signs.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <label className="focus-within:ring-2 focus-within:ring-cyanx">
            <input ref={fileRef} type="file" accept="video/*" multiple className="sr-only" disabled={!!progress}
              onChange={(e) => e.target.files?.length && teachFiles(e.target.files)} />
            <span className={`glass inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold ${progress ? "opacity-50" : "hover:border-cyanx/50"}`}>
              <Upload size={18} aria-hidden="true" /> Choose video files
            </span>
          </label>
          {count ? <Button variant="ghost" icon={Trash2} onClick={() => { clearTaught(); refresh(); setMsg({ tone: "info", text: "Taught signs cleared. The built-in templates are used again." }); }}>Clear taught signs</Button> : null}
        </div>
        {progress ? <p className="mt-3 text-sm text-cyanx" role="status">{progress}</p> : null}
      </div>
      {msg ? <div className="mt-4"><Notice tone={msg.tone}>{msg.text}</Notice></div> : null}
    </GlassCard>
  );
}
