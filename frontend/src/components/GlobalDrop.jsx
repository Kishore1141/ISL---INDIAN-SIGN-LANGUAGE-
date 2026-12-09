import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { UploadCloud } from "lucide-react";

export const DROP_EVENT = "isl:drop-video";

// Drag a video file anywhere onto the window. It opens the Video page and starts the analysis.
export default function GlobalDrop() {
  const [over, setOver] = useState(false);
  const [note, setNote] = useState("");
  const depth = useRef(0);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const pathRef = useRef(pathname);
  pathRef.current = pathname;

  useEffect(() => {
    const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes("Files");
    const enter = (e) => { if (!hasFiles(e)) return; e.preventDefault(); depth.current++; setOver(true); };
    const overFn = (e) => { if (!hasFiles(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = "copy"; };
    const leave = (e) => { if (!hasFiles(e)) return; depth.current = Math.max(0, depth.current - 1); if (!depth.current) setOver(false); };
    const drop = (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth.current = 0; setOver(false);
      const file = [...e.dataTransfer.files].find((f) => f.type.startsWith("video/") || /\.(mp4|webm|mov|m4v)$/i.test(f.name));
      if (!file) { setNote("That was not a video file. Drop an MP4 or WebM video."); setTimeout(() => setNote(""), 3500); return; }
      if (pathRef.current === "/video") window.dispatchEvent(new CustomEvent(DROP_EVENT, { detail: file }));
      else navigate("/video", { state: { dropFile: file } });
    };
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragover", overFn);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragenter", enter); window.removeEventListener("dragover", overFn);
      window.removeEventListener("dragleave", leave); window.removeEventListener("drop", drop);
    };
  }, [navigate]);

  return (
    <>
      <AnimatePresence>
        {over ? (
          <motion.div
            className="pointer-events-none fixed inset-0 z-[80] grid place-items-center bg-navy-950/80 backdrop-blur-sm"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            role="status"
          >
            <motion.div
              className="m-6 grid w-full max-w-lg place-items-center gap-3 rounded-3xl border-2 border-dashed border-cyanx bg-cyanx/10 p-12 text-center"
              initial={{ scale: 0.92 }} animate={{ scale: 1 }}
            >
              <UploadCloud size={56} className="text-cyanx" aria-hidden="true" />
              <p className="font-display text-2xl font-extrabold">Drop the video to analyze it</p>
              <p className="text-sm text-muted">The first 5 seconds are analyzed and shown as English.</p>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
      {note ? <div role="alert" className="glass fixed bottom-5 left-1/2 z-[80] -translate-x-1/2 rounded-xl px-4 py-3 text-sm">{note}</div> : null}
    </>
  );
}
