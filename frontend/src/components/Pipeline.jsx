import { motion, useReducedMotion } from "framer-motion";
import { Camera, Languages, Network, Volume2 } from "lucide-react";
import { StatusPill } from "./ui.jsx";

// Four connected stages. Each status comes from real application state, not from a script.
export default function Pipeline({ videoActive, glossCount, hasSentence, audioReady, hasAttention, waitingLabel = "Waiting for glosses", recognitionStage }) {
  const reduce = useReducedMotion();
  const stages = [
    {
      title: "Video input",
      icon: Camera,
      desc: "Webcam frames",
      status: videoActive ? ["ok", "Camera live"] : ["neutral", "Camera off"],
    },
    {
      title: recognitionStage?.title || "Gloss recognition",
      icon: Network,
      desc: recognitionStage?.desc || "Sign tokens",
      status: glossCount > 0
        ? ["ok", recognitionStage?.doneLabel ? recognitionStage.doneLabel(glossCount) : `${glossCount} gloss${glossCount === 1 ? "" : "es"}`]
        : ["warn", waitingLabel],
    },
    {
      title: "Seq2seq + attention",
      icon: Languages,
      desc: "Encoder, attention, decoder",
      status: hasSentence ? ["ok", hasAttention ? "Attention measured" : "Sentence generated"] : ["neutral", "Idle"],
    },
    {
      title: "Text and speech",
      icon: Volume2,
      desc: "Sentence and audio",
      status: audioReady ? ["ok", "Audio ready"] : hasSentence ? ["info", "Text ready"] : ["neutral", "Idle"],
    },
  ];
  return (
    <ol className="grid gap-4 md:grid-cols-4" aria-label="AI pipeline status">
      {stages.map((s, i) => {
        const Icon = s.icon;
        return (
          <li key={s.title} className="relative">
            <motion.div
              className="glass h-full rounded-2xl p-4"
              initial={reduce ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.08 }}
            >
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-cyanx/25 to-violetx/25 text-cyanx">
                  <Icon size={18} aria-hidden="true" />
                </span>
                <div>
                  <p className="font-jakarta text-xs text-muted">Stage {i + 1}</p>
                  <p className="font-display text-sm font-bold">{s.title}</p>
                </div>
              </div>
              <p className="mt-3 text-xs text-muted">{s.desc}</p>
              <div className="mt-3"><StatusPill tone={s.status[0]}>{s.status[1]}</StatusPill></div>
            </motion.div>
            {i < stages.length - 1 ? (
              <svg className="absolute -right-3 top-1/2 z-10 hidden h-4 w-6 -translate-y-1/2 md:block" viewBox="0 0 24 16" aria-hidden="true">
                <motion.path
                  d="M1 8 H20 M15 3 L21 8 L15 13"
                  fill="none"
                  style={{ stroke: "rgb(var(--accent))" }}
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  initial={reduce ? false : { pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: 0.6, delay: 0.3 + i * 0.1 }}
                />
              </svg>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
