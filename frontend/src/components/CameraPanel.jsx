import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { Camera, CameraOff, Upload, Scan, ShieldAlert } from "lucide-react";
import { Button, StatusPill, Notice } from "./ui.jsx";

import { bestHand, createHandLandmarker } from "../lib/handTracker.js";

// Read a theme colour (an "r g b" triplet CSS variable) for canvas drawing.
function themeColor(name, fallback, alpha) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim().replace(/\s+/g, ",");
  return `rgba(${v || fallback},${alpha})`;
}

const CAPTURE_MS = 3000;
const MAX_FRAMES = 90;

const STEPS = ["Camera Connected", "Detecting Gestures", "Processing Sequence", "Recognition Complete"];

const CameraPanel = forwardRef(function CameraPanel({ cameraId, onCameraIdChange, onCapture, onUploadVideo, processing, stepIndex, onStepChange, onCameraStateChange, onTrackingChange }, ref) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const landmarkerRef = useRef(null);
  const rafRef = useRef(0);
  const recordingRef = useRef(null);
  // Keep the latest callback in a ref: the animation loop outlives the render that created it.
  const onCaptureRef = useRef(onCapture);
  onCaptureRef.current = onCapture;

  const [camState, setCamState] = useState("off"); // off | starting | on | error
  const [error, setError] = useState("");
  const [permission, setPermission] = useState("unknown");
  const [devices, setDevices] = useState([]);
  const [tracking, setTracking] = useState("idle"); // idle | loading | on | unavailable
  const [trackingNote, setTrackingNote] = useState("");
  const [recording, setRecording] = useState(false);
  const [handsSeen, setHandsSeen] = useState(0);

  useEffect(() => {
    let status;
    navigator.permissions?.query({ name: "camera" }).then((s) => {
      status = s;
      setPermission(s.state);
      s.onchange = () => setPermission(s.state);
    }).catch(() => setPermission("unknown"));
    return () => { if (status) status.onchange = null; };
  }, []);

  useEffect(() => () => stopAll(), []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { onCameraStateChange && onCameraStateChange(camState === "on"); }, [camState]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { onTrackingChange && onTrackingChange(tracking === "on"); }, [tracking]); // eslint-disable-line react-hooks/exhaustive-deps

  async function refreshDevices() {
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      setDevices(list.filter((d) => d.kind === "videoinput"));
    } catch { setDevices([]); }
  }

  async function loadTracker() {
    if (landmarkerRef.current) return true;
    setTracking("loading");
    try {
      landmarkerRef.current = await createHandLandmarker({ numHands: 2 });
      setTracking("on");
      setTrackingNote("Hand landmarks are drawn on the preview. Recognition itself is not connected yet.");
      return true;
    } catch (err) {
      setTracking("unavailable");
      setTrackingNote("Hand tracking could not load (" + (err?.message || "network or browser issue") + "). The camera preview still works.");
      return false;
    }
  }

  function drawLandmarks(results) {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video) return;
    const w = video.videoWidth || 640;
    const h = video.videoHeight || 480;
    if (canvas.width !== w) { canvas.width = w; canvas.height = h; }
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, w, h);
    const hands = results?.landmarks || [];
    hands.forEach((hand) => {
      ctx.strokeStyle = themeColor("--accent", "53,214,245", 0.9);
      ctx.lineWidth = 3;
      ctx.beginPath();
      [[0,1,2,3,4],[0,5,6,7,8],[5,9,13,17],[9,10,11,12],[13,14,15,16],[17,18,19,20],[0,17]].forEach((chain) => {
        chain.forEach((idx, k) => {
          const p = hand[idx];
          const x = (1 - p.x) * w; // mirrored like a selfie view
          const y = p.y * h;
          k === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        });
      });
      ctx.stroke();
      ctx.fillStyle = themeColor("--accent-2", "146,117,255", 1);
      hand.forEach((p) => {
        ctx.beginPath();
        ctx.arc((1 - p.x) * w, p.y * h, 4, 0, Math.PI * 2);
        ctx.fill();
      });
    });
    setHandsSeen(hands.length);
  }

  function loop() {
    const video = videoRef.current;
    const lm = landmarkerRef.current;
    if (video && lm && video.readyState >= 2) {
      try {
        const results = lm.detectForVideo(video, performance.now());
        drawLandmarks(results);
        if (recordingRef.current) {
          const picked = bestHand(results);
          const frame = picked
            ? picked.map((p) => [round(p.x), round(p.y), round(p.z)])
            : null;
          recordingRef.current.frames.push(frame);
          if (recordingRef.current.frames.length >= MAX_FRAMES) finishRecording();
        }
      } catch { /* a single bad frame is skipped */ }
    }
    rafRef.current = requestAnimationFrame(loop);
  }

  function round(v) { return Math.round(v * 10000) / 10000; }

  async function startCamera() {
    if (streamRef.current) return true;
    setError("");
    setCamState("starting");
    setStepIndex(0);
    try {
      const constraints = { video: cameraId ? { deviceId: { exact: cameraId } } : { facingMode: "user" }, audio: false };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;
      setPermission("granted");
      const video = videoRef.current;
      video.srcObject = stream;
      await video.play().catch(() => {});
      setCamState("on");
      setStepIndex(1);
      refreshDevices();
      const ok = await loadTracker();
      if (ok) rafRef.current = requestAnimationFrame(loop);
      return true;
    } catch (err) {
      setCamState("error");
      const map = {
        NotAllowedError: "Camera permission was denied. Allow camera access in your browser settings, then try again.",
        SecurityError: "The camera needs a secure page (https or localhost).",
        NotFoundError: "No camera was found on this device.",
        NotReadableError: "The camera is in use by another app. Close it and try again.",
        OverconstrainedError: "The selected camera is not available. Choose another camera in Settings.",
      };
      setError(map[err.name] || `Camera could not start (${err.name || "unknown error"}).`);
      if (err.name === "NotAllowedError") setPermission("denied");
      return false;
    }
  }

  function stopAll() {
    cancelAnimationFrame(rafRef.current);
    recordingRef.current = null;
    setRecording(false);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    const canvas = canvasRef.current;
    if (canvas) canvas.getContext("2d").clearRect(0, 0, canvas.width, canvas.height);
    setCamState("off");
    setHandsSeen(0);
  }

  function setStepIndex(i) { onStepChange && onStepChange(i); }

  // Lets the page start the camera or capture a sign from its main button.
  useImperativeHandle(ref, () => ({
    start: startCamera,
    capture: startCapture,
    isOn: () => camState === "on",
    isRecording: () => recording,
    trackingOn: () => tracking === "on",
    trackingState: () => tracking,
  }));

  function startCapture() {
    if (tracking === "loading") {
      setError("Hand tracking is still loading. Wait a moment, then capture the sign.");
      return;
    }
    if (tracking !== "on") {
      setError("Hand tracking is not running, so there is no sign sequence to capture. Type the glosses on the Text page instead.");
      return;
    }
    recordingRef.current = { frames: [] };
    setRecording(true);
    setStepIndex(2);
    setTimeout(() => { if (recordingRef.current) finishRecording(); }, CAPTURE_MS);
  }

  function finishRecording() {
    const rec = recordingRef.current;
    recordingRef.current = null;
    setRecording(false);
    if (!rec) return;
    const frames = rec.frames.filter(Boolean);
    onCaptureRef.current && onCaptureRef.current({ frames: rec.frames.length, handFrames: frames.length, landmarks: rec.frames });
  }

  const cameraTone = camState === "on" ? "ok" : camState === "error" ? "error" : camState === "starting" ? "info" : "neutral";

  return (
    <section aria-labelledby="camera-title" className="glass glow-border rounded-2xl p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="camera-title" className="font-display text-lg font-bold">Live camera</h2>
        <div className="flex flex-wrap gap-2">
          <StatusPill tone={cameraTone}>{camState === "on" ? "Camera connected" : camState === "starting" ? "Starting camera" : camState === "error" ? "Camera error" : "Camera off"}</StatusPill>
          <StatusPill tone={permission === "granted" ? "ok" : permission === "denied" ? "error" : "neutral"}>Permission: {permission}</StatusPill>
        </div>
      </div>

      <div className="relative mt-4 aspect-video overflow-hidden rounded-xl border border-white/10 bg-navy-950">
        <video ref={videoRef} muted playsInline className="h-full w-full scale-x-[-1] object-cover" aria-label="Live camera preview" />
        <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full scale-x-[-1]" aria-hidden="true" />
        {camState !== "on" ? (
          <div className="absolute inset-0 grid place-items-center p-6 text-center">
            <div>
              <Camera size={36} className="mx-auto text-cyanx" aria-hidden="true" />
              <p className="mt-3 font-display text-lg font-bold">AI Vision System Standby</p>
              <p className="mt-1 text-sm text-muted">Start the camera to see the preview. Video stays on this device.</p>
            </div>
          </div>
        ) : (
          <>
            <div className="pointer-events-none absolute inset-x-0 h-24 bg-gradient-to-b from-cyanx/0 via-cyanx/25 to-cyanx/0 animate-scan" aria-hidden="true" />
            <div className="absolute left-3 top-3 flex items-center gap-2 rounded-full bg-navy-950/70 px-3 py-1 text-xs font-semibold text-cyanx">
              <span className="h-2 w-2 animate-pulseglow rounded-full bg-emeraldx" /> AI Vision System Active
            </div>
          </>
        )}
        {processing ? (
          <div className="absolute inset-0 grid place-items-center bg-navy-950/50 backdrop-blur-sm" role="status" aria-live="polite">
            <div className="flex items-center gap-3 text-sm font-semibold">
              <span className="h-5 w-5 animate-spin rounded-full border-2 border-cyanx border-t-transparent" aria-hidden="true" />
              Processing sign sequence...
            </div>
          </div>
        ) : null}
      </div>

      <ol className="mt-4 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4" aria-label="Camera and recognition steps">
        {STEPS.map((s, i) => (
          <li key={s} className={`rounded-lg border px-2 py-2 text-center font-medium ${i <= stepIndex ? "border-cyanx/40 bg-cyanx/10 text-cyanx" : "border-white/10 text-muted"}`}>
            {s}
          </li>
        ))}
      </ol>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button icon={Camera} onClick={startCamera} disabled={camState === "on" || camState === "starting"}>Start camera</Button>
        <Button variant="secondary" icon={CameraOff} onClick={stopAll} disabled={camState === "off"}>Stop camera</Button>
        <Button variant="secondary" icon={Scan} onClick={startCapture} disabled={camState !== "on" || tracking !== "on" || recording || processing}>
          {recording ? "Capturing..." : "Capture sign"}
        </Button>
        <label className="focus-ring glass inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl px-4 text-sm font-semibold text-slate-100">
          <Upload size={18} aria-hidden="true" /> Upload video
          <input
            type="file"
            accept="video/*"
            className="sr-only"
            disabled={processing}
            onChange={(e) => { const f = e.target.files?.[0]; if (f) onUploadVideo && onUploadVideo(f); e.target.value = ""; }}
          />
        </label>
      </div>

      {devices.length > 1 ? (
        <div className="mt-3">
          <label htmlFor="camera-select" className="text-sm text-muted">Camera</label>
          <select id="camera-select" value={cameraId} onChange={(e) => onCameraIdChange(e.target.value)} className="focus-ring ml-2 rounded-lg border border-slate-500/40 bg-transparent px-2 py-1.5 text-sm">
            <option value="" className="text-black">Default</option>
            {devices.map((d) => <option key={d.deviceId} value={d.deviceId} className="text-black">{d.label || "Camera"}</option>)}
          </select>
        </div>
      ) : null}

      <div className="mt-4 space-y-3 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill tone={tracking === "on" ? "ok" : tracking === "unavailable" ? "warn" : "neutral"}>
            Hand tracking: {tracking === "on" ? "running" : tracking === "loading" ? "loading" : tracking === "unavailable" ? "unavailable" : "idle"}
          </StatusPill>
          {tracking === "on" ? <span className="text-muted">Hands in view: {handsSeen}</span> : null}
        </div>
        {trackingNote ? <p className="text-xs text-muted">{trackingNote}</p> : null}
        {error ? (
          <Notice tone="error" title="Camera problem">
            <span className="inline-flex items-center gap-1.5"><ShieldAlert size={14} aria-hidden="true" /> {error}</span>
          </Notice>
        ) : null}
      </div>
    </section>
  );
});

export default CameraPanel;
