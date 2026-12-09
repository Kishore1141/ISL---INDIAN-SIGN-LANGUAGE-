import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { Button } from "./ui.jsx";
import { plainEnglish } from "../lib/english.js";

// Where a filed clip can be played from: next to the page in the standalone build
// (videos/<file>), or from the Flask server.
export const clipUrl = (file) => (import.meta.env.VITE_STANDALONE ? `videos/${file}` : `/api/clip/${file}`);

// Plays one clip. The original file is used when it sits next to the page (videos/ folder or the
// server). Failing that, the standalone build falls back to a small copy embedded in the page.
function ClipVideo({ file }) {
  const [src, setSrc] = useState(clipUrl(file));
  const [tried, setTried] = useState(false);
  const [missing, setMissing] = useState(false);
  useEffect(() => { setSrc(clipUrl(file)); setTried(false); setMissing(false); }, [file]);
  async function fallback() {
    if (tried || !import.meta.env.VITE_STANDALONE) { setMissing(true); return; }
    setTried(true);
    try {
      const mod = await import("../engine/clips.json");
      const embedded = mod.default[file];
      if (embedded) setSrc(embedded); else setMissing(true);
    } catch {
      setMissing(true);
    }
  }
  if (missing) return <p className="rounded-xl bg-black/40 p-6 text-center text-sm text-muted">This clip could not be loaded.</p>;
  return <video key={src.slice(0, 40)} src={src} onError={fallback} controls autoPlay loop muted playsInline className="max-h-[60vh] w-full rounded-xl bg-black" />;
}

export default function ClipModal({ sign, onClose, onOpenText }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!sign) return undefined;
    const key = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", key);
    ref.current?.focus();
    return () => window.removeEventListener("keydown", key);
  }, [sign, onClose]);
  return (
    <AnimatePresence>
      {sign ? (
        <motion.div
          className="fixed inset-0 z-[70] grid place-items-center bg-black/70 p-4 backdrop-blur-sm"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            role="dialog" aria-modal="true" aria-label={`${plainEnglish(sign.english)} clip`} tabIndex={-1} ref={ref}
            className="glass w-full max-w-xl rounded-2xl p-5 shadow-glass outline-none"
            initial={{ scale: 0.9, y: 24, opacity: 0 }} animate={{ scale: 1, y: 0, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }}
            transition={{ type: "spring", stiffness: 260, damping: 24 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-display text-xl font-bold text-cyanx">{plainEnglish(sign.english)}</p>
              </div>
              <button type="button" onClick={onClose} aria-label="Close" className="focus-ring grid h-9 w-9 place-items-center rounded-lg text-slate-300 hover:bg-white/10"><X size={18} aria-hidden="true" /></button>
            </div>
            <div className="mt-4 space-y-3">
              {(sign.files || []).map((f) => (
                <ClipVideo key={f} file={f} />
              ))}
              {!sign.files?.length ? <p className="text-sm text-muted">No clip file is listed for this sign.</p> : null}
            </div>
            
            {onOpenText ? <div className="mt-4"><Button variant="secondary" size="sm" onClick={() => onOpenText(sign)}>Open on the Text page</Button></div> : null}
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
