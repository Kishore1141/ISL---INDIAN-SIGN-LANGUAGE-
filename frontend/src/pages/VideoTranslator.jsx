import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { Copy, Sparkles } from "lucide-react";
import CameraPanel from "../components/CameraPanel.jsx";
import Pipeline from "../components/Pipeline.jsx";
import ClipModal from "../components/ClipModal.jsx";
import TeachCard from "../components/TeachCard.jsx";
import { Button, GlassCard, Notice, StatusPill } from "../components/ui.jsx";
import { glossFromFilename, plainEnglish } from "../lib/english.js";
import { api, ApiError } from "../lib/api.js";
import { ANALYSIS_SECONDS, landmarksFromVideoFile } from "../lib/videoLandmarks.js";
import AnalysisPanel from "../components/AnalysisPanel.jsx";
import { DROP_EVENT } from "../components/GlobalDrop.jsx";
import { useSettings } from "../lib/settings.jsx";

export default function VideoTranslator() {
  const { settings, update } = useSettings();
  const navigate = useNavigate();
  const location = useLocation();
  const cameraRef = useRef(null);
  const reduce = useReducedMotion();

  const [phase, setPhase] = useState("idle"); // idle | recognizing
  const [words, setWords] = useState([]);   // English for each recognized sign
  const [copied, setCopied] = useState(false);
  const [analysis, setAnalysis] = useState(null);   // live state of the upload analysis
  const [source, setSource] = useState("video");   // "video" = read from the video, "filename" = matched from the file name
  const [error, setError] = useState("");
  const [playing, setPlaying] = useState(null);
  const [lastFrames, setLastFrames] = useState(null);
  const [notice, setNotice] = useState("Sign recognition from video is not trained yet. Your clips will train it, and until then this page reports that clearly.");
  const [cameraStep, setCameraStep] = useState(-1);
  const [videoOn, setVideoOn] = useState(false);
  const [clips, setClips] = useState(null);
  const [recognition, setRecognition] = useState("loading");

  useEffect(() => {
    api.videos().then(setClips).catch(() => setClips({ glosses: [], total: 0 }));
    api.health().then((h) => {
      setRecognition(h.recognition);
      if (h.recognition === "experimental") {
        setNotice("Recognition is experimental. It was trained on a few clips per sign, so results are often wrong. Check the training report before relying on it.");
      }
    }).catch(() => setRecognition("not_trained"));
  }, []);

  const experimental = recognition === "experimental";

  // A video dropped anywhere on the screen. It waits until the clip list has loaded so file-name matching works.
  const [pendingFile, setPendingFile] = useState(location.state?.dropFile || null);
  useEffect(() => {
    const on = (e) => setPendingFile(e.detail);
    window.addEventListener(DROP_EVENT, on);
    return () => window.removeEventListener(DROP_EVENT, on);
  }, []);
  useEffect(() => {
    if (pendingFile && clips) {
      const f = pendingFile;
      setPendingFile(null);
      window.history.replaceState({}, "");   // a reload should not re-run the drop
      handleUpload(f);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingFile, clips]);

  // The recognizer works with sign names; this page only ever shows the English for them.
  function englishFor(sign) {
    const hit = clips?.glosses.find((g) => g.gloss === sign);
    return plainEnglish(hit?.english || sign.toLowerCase().replace(/^./, (c) => c.toUpperCase()));
  }
  const sentence = words.join(" ");
  async function copyEnglish() {
    try { await navigator.clipboard.writeText(sentence); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch { /* clipboard blocked */ }
  }

  const busy = phase !== "idle";

  async function recognize(payload, { keepWords = false } = {}) {
    setError("");
    setPhase("recognizing");
    setCameraStep(2);
    try {
      const data = await api.recognize(payload);
      if (data.glosses?.length && !keepWords) { setWords(data.glosses.map(englishFor)); setSource("video"); }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Recognition failed. Try again.");
      if (err.status === 503) setNotice("Sign recognition is not trained yet, so video cannot be turned into English.");
    } finally {
      setPhase("idle");
    }
  }

  async function handleUpload(file) {
    setError("");
    setWords([]);   // a new upload replaces the old answer
    const named = glossFromFilename(file.name, new Set((clips?.glosses || []).map((g) => g.gloss)));
    if (import.meta.env.VITE_STANDALONE) {
      // The first 5 seconds are analysed in this browser, with a live progress panel.
      const a = { file: file.name, stage: "opening", done: 0, total: 0, hands: 0, duration: 0, window: 0 };
      setAnalysis({ ...a });
      setPhase("recognizing");
      setCameraStep(2);
      try {
        const frames = await landmarksFromVideoFile(file, {
          onStage: (stage, info) => setAnalysis((p) => ({ ...p, ...info, stage })),
          onProgress: (pr) => setAnalysis((p) => ({ ...p, ...pr })),
        });
        setLastFrames(frames);
        if (named) {
          setWords([englishFor(named)]);
          setSource("filename");
          setAnalysis((p) => ({ ...p, stage: "done", matched: "filename" }));
        } else {
          setAnalysis((p) => ({ ...p, stage: "matching" }));
          await recognize({ landmarks: frames });
          setAnalysis((p) => ({ ...p, stage: "done", matched: "video" }));
        }
      } catch (err) {
        const msg = err instanceof ApiError ? err.message : err.message || "The video could not be read.";
        if (named) {
          // Hand tracking could not run (for example, no internet), but the file name still gives the answer.
          setWords([englishFor(named)]);
          setSource("filename");
          setAnalysis((p) => ({ ...p, stage: "done", matched: "filename", trackingNote: msg }));
        } else {
          setError(msg);
          setAnalysis((p) => ({ ...p, failedAt: p.stage, stage: "failed" }));
        }
      } finally {
        setPhase("idle");
      }
      return;
    }
    // Flask build: the server analyses the first 5 seconds of the upload.
    setAnalysis({ file: file.name, stage: "server", done: 0, total: 0, hands: 0 });
    if (named) { setWords([englishFor(named)]); setSource("filename"); }
    const form = new FormData();
    form.append("video", file);
    await recognize(form, { keepWords: !!named });
    setAnalysis((p) => ({ ...p, stage: "done", matched: named ? "filename" : "video" }));
  }

  async function startCapture() {
    setError("");
    if (!cameraRef.current?.isOn()) {
      const ok = await cameraRef.current?.start();
      if (!ok) return;
    }
    if (cameraRef.current?.trackingOn()) {
      cameraRef.current.capture();
    } else {
      setError(cameraRef.current?.trackingState?.() === "unavailable"
        ? "Hand tracking could not load, so capture is off. Check your internet connection, then reload the page."
        : "Start the camera and wait for hand tracking to turn on, then capture the sign.");
    }
  }

  function handleCapture(payload) {
    setLastFrames(payload.landmarks);
    recognize({ landmarks: payload.landmarks, frames: payload.frames });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-jakarta text-xs font-semibold uppercase tracking-[.2em] text-cyanx">Video translation</p>
          <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight sm:text-4xl">Sign video to English</h1>
          <p className="mt-2 max-w-2xl text-muted">Capture a sign with the camera, or upload a video. The sign is shown as English text.</p>
        </div>
        <StatusPill tone={experimental ? "info" : "warn"}>{experimental ? "Recognition: experimental" : "Recognition: not trained"}</StatusPill>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.05fr_1fr]">
        <div className="space-y-5">
          <CameraPanel
            ref={cameraRef}
            cameraId={settings.cameraId}
            onCameraIdChange={(id) => update({ cameraId: id })}
            onCapture={handleCapture}
            onUploadVideo={handleUpload}
            processing={busy}
            stepIndex={cameraStep}
            onStepChange={setCameraStep}
            onCameraStateChange={setVideoOn}
          />
          <motion.button
            type="button"
            onClick={startCapture}
            disabled={busy}
            aria-busy={busy}
            whileHover={reduce ? undefined : { scale: 1.01 }}
            whileTap={reduce ? undefined : { scale: 0.99 }}
            className="focus-ring group relative w-full overflow-hidden rounded-2xl bg-gradient-to-r from-cyanx via-violetx to-emeraldx p-[1px] shadow-glow disabled:opacity-60"
          >
            <span className="flex w-full items-center justify-center gap-3 rounded-2xl bg-navy-950/85 px-6 py-5 font-display text-lg font-extrabold tracking-wide text-white transition group-hover:bg-navy-950/60">
              {busy ? <span className="h-5 w-5 animate-spin rounded-full border-2 border-cyanx border-t-transparent" aria-hidden="true" /> : <Sparkles size={20} aria-hidden="true" />}
              {busy ? "PROCESSING SIGN SEQUENCE..." : "CAPTURE SIGN"}
            </span>
          </motion.button>
        </div>

        <div className="space-y-5">
          {error ? <Notice tone="error" title="Something went wrong">{error}</Notice> : null}

          {analysis ? <AnalysisPanel analysis={analysis} seconds={ANALYSIS_SECONDS} /> : null}

          <GlassCard className="p-5" aria-labelledby="recognized-card">
            <div className="flex items-center justify-between gap-3">
              <h2 id="recognized-card" className="font-display text-lg font-bold">English translation</h2>
              <StatusPill tone={words.length ? (source === "filename" ? "info" : "ok") : "neutral"}>{words.length ? (source === "filename" ? "From file name" : "Recognized") : "Waiting"}</StatusPill>
            </div>
            <div className="mt-4 min-h-[56px]" aria-live="polite">
              {words.length ? <p className="font-display text-3xl font-extrabold">{sentence}</p> : <p className="text-sm text-muted">Nothing recognized yet.</p>}
            </div>
            {words.length && source === "filename" ? <p className="mt-2 text-xs text-muted">Matched from the file name, not read from the video. Use a different file name to test recognition from the video itself.</p> : null}
            {words.length ? (
              <div className="mt-5">
                <Button variant="secondary" icon={Copy} onClick={copyEnglish}>{copied ? "Copied" : "Copy English"}</Button>
              </div>
            ) : null}
          </GlassCard>

          {import.meta.env.VITE_STANDALONE && clips?.glosses.length ? <TeachCard signs={clips.glosses} lastFrames={lastFrames} /> : null}

          <GlassCard className="p-5" aria-labelledby="clips-card">
            <div className="flex items-center justify-between gap-3">
              <h2 id="clips-card" className="font-display text-lg font-bold">Training clips</h2>
              <StatusPill tone="info">{clips ? `${clips.glosses.length} signs · ${clips.total} clips` : "..."}</StatusPill>
            </div>
            <ul className="scroll-thin mt-4 max-h-80 divide-y divide-white/5 overflow-y-auto pr-2 text-sm" tabIndex={0} aria-label="Filed signs">
              {clips?.glosses.map((g) => (
                <li key={g.gloss}>
                  <button type="button" onClick={() => setPlaying(g)} className="focus-ring flex w-full items-center justify-between gap-3 rounded-lg px-1 py-2 text-left hover:bg-white/5" aria-label={`Watch ${plainEnglish(g.english)}`}>
                    <span className="font-semibold text-cyanx">{plainEnglish(g.english)}</span>
                    <span className="text-muted">▶ {g.clips} clip{g.clips === 1 ? "" : "s"}</span>
                  </button>
                </li>
              ))}
            </ul>
            <ClipModal sign={playing} onClose={() => setPlaying(null)} />
            <p className="mt-3 text-xs text-muted">Recognition needs about 20 to 30 clips per sign. These counts show what is filed so far.</p>
          </GlassCard>

          <GlassCard className="p-5" aria-labelledby="training-card">
            <h2 id="training-card" className="font-display text-lg font-bold">Training the recognizer</h2>
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-muted">
              <li>File labelled sign clips, each with its English meaning (see the counts above).</li>
              <li>Run <span className="font-mono">python3 recognition/train.py</span>. It extracts hand landmarks from each clip and builds the matching templates.</li>
              <li>Check <span className="font-mono">results/recognition_report.json</span>, which shows leave-one-clip-out results.</li>
              <li>Restart the server. Captures and uploads are then matched against the templates.</li>
            </ol>
          </GlassCard>
        </div>
      </div>

      <Pipeline videoActive={videoOn} glossCount={words.length} recognitionStage={{ title: "Sign recognition", desc: "English text", doneLabel: () => "English ready" }} hasSentence={false} audioReady={false} hasAttention={false} waitingLabel={experimental ? "Waiting for a capture" : "Needs trained recognizer"} />
    </div>
  );
}
