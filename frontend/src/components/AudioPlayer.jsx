import { useEffect, useRef, useState } from "react";
import { Pause, Play, RotateCcw, Square } from "lucide-react";
import { Button } from "./ui.jsx";
import { SPEEDS } from "../lib/constants.js";
import Waveform from "./Waveform.jsx";

// Plays a backend audio file. Speed uses the browser's playbackRate (it does not change the voice).
export default function AudioPlayer({ src, speed, onSpeedChange, onError }) {
  const audioRef = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [current, setCurrent] = useState(0);

  useEffect(() => {
    const a = audioRef.current;
    if (a) a.playbackRate = speed;
  }, [speed, src]);

  const fmt = (s) => (Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}` : "0:00");

  return (
    <div className="space-y-3">
      <audio
        ref={audioRef}
        src={src || undefined}
        preload="auto"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
        onTimeUpdate={(e) => {
          const a = e.currentTarget;
          setCurrent(a.currentTime);
          setProgress(a.duration ? a.currentTime / a.duration : 0);
        }}
        onError={() => onError && onError("The audio file could not be loaded.")}
      />
      <Waveform active={playing} />
      <div>
        <label htmlFor="audio-progress" className="sr-only">Audio progress</label>
        <input
          id="audio-progress"
          type="range"
          min={0}
          max={1}
          step={0.001}
          value={progress}
          disabled={!src}
          onChange={(e) => {
            const a = audioRef.current;
            if (a && a.duration) a.currentTime = Number(e.target.value) * a.duration;
          }}
          className="h-2 w-full cursor-pointer accent-cyan-400 disabled:cursor-not-allowed"
          aria-valuetext={`${fmt(current)} of ${fmt(duration)}`}
        />
        <div className="mt-1 flex justify-between font-mono text-xs text-muted">
          <span>{fmt(current)}</span>
          <span>{fmt(duration)}</span>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="primary"
          size="sm"
          icon={playing ? Pause : Play}
          disabled={!src}
          aria-label={playing ? "Pause audio" : "Play audio"}
          onClick={() => {
            const a = audioRef.current;
            if (!a) return;
            playing ? a.pause() : a.play().catch(() => onError && onError("Playback was blocked. Press play again."));
          }}
        >
          {playing ? "Pause" : "Play audio"}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          icon={Square}
          disabled={!src}
          onClick={() => {
            const a = audioRef.current;
            if (a) { a.pause(); a.currentTime = 0; }
          }}
        >
          Stop
        </Button>
        <Button
          variant="secondary"
          size="sm"
          icon={RotateCcw}
          disabled={!src}
          onClick={() => {
            const a = audioRef.current;
            if (a) { a.currentTime = 0; a.play().catch(() => {}); }
          }}
        >
          Replay
        </Button>
        <label className="ml-auto flex items-center gap-2 text-sm text-muted">
          Speed
          <select
            value={speed}
            onChange={(e) => onSpeedChange(Number(e.target.value))}
            className="focus-ring rounded-lg border border-slate-500/40 bg-transparent px-2 py-1.5 text-slate-200"
          >
            {SPEEDS.map((s) => <option key={s} value={s} className="text-black">{s}x</option>)}
          </select>
        </label>
      </div>
    </div>
  );
}
