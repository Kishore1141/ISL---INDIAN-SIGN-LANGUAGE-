import { Camera, Cpu, Eye, Languages, Volume2, Hand, ArrowDown } from "lucide-react";
import { GlassCard, Reveal, SectionHeading, StatusPill } from "../components/ui.jsx";

const STEPS = [
  { icon: Camera, title: "Capture sign language", text: "The browser camera streams frames. Your video stays on this device unless you upload a file.", status: ["ok", "Live"] },
  { icon: Hand, title: "Track hands", text: "MediaPipe hand tracking finds 21 landmarks per hand and draws them on the preview.", status: ["ok", "Live in browser"] },
  { icon: Eye, title: "Recognize sign glosses", text: "The hand movement is compared with your filed clips, and the closest sign becomes the gloss. It is experimental: accuracy is not measured yet, and the Video page lets you teach it corrections.", status: ["info", "Experimental"] },
  { icon: Languages, title: "Generate the sentence", text: "A seq2seq encoder reads the glosses. Attention picks the relevant signs for each word, and the decoder writes an English sentence.", status: ["ok", "Trained"] },
  { icon: Volume2, title: "Speak it", text: "The sentence goes to gTTS for a natural voice, or to pyttsx3 offline. Audio is cached so replays are instant.", status: ["ok", "Live"] },
];

export default function HowItWorks() {
  return (
    <div className="space-y-12">
      <SectionHeading eyebrow="How it works" title="From a sign to spoken words" subtitle="The pipeline in plain steps. Each step shows whether it is working in this build." />

      <ol className="mx-auto max-w-3xl space-y-4">
        {STEPS.map((s, i) => {
          const Icon = s.icon;
          return (
            <Reveal as="li" key={s.title} delay={i * 0.05}>
              <GlassCard className="flex gap-4 p-5 sm:p-6">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-cyanx to-violetx text-navy-900"><Icon size={22} aria-hidden="true" /></span>
                <div className="flex-1">
                  <p className="font-jakarta text-xs font-semibold uppercase tracking-wider text-muted">Step {i + 1}</p>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-display text-lg font-bold">{s.title}</h2>
                    <StatusPill tone={s.status[0]}>{s.status[1]}</StatusPill>
                  </div>
                  <p className="mt-2 leading-relaxed text-muted">{s.text}</p>
                </div>
              </GlassCard>
              {i < STEPS.length - 1 ? <div className="flex justify-center py-1 text-cyanx" aria-hidden="true"><ArrowDown size={20} /></div> : null}
            </Reveal>
          );
        })}
      </ol>

      <section aria-labelledby="attn" className="grid gap-6 md:grid-cols-2">
        <GlassCard className="p-6">
          <h2 id="attn" className="font-display text-xl font-bold">What attention means</h2>
          <p className="mt-3 leading-relaxed text-muted">For each English word, the model gives a weight to every sign. A high weight means that sign mattered for that word. In the translator, the table shows these real weights when you turn on attention.</p>
        </GlassCard>
        <GlassCard className="p-6">
          <h2 className="font-display text-xl font-bold">What to try</h2>
          <ul className="mt-3 list-inside list-disc space-y-2 text-muted">
            <li>Tap a few glosses in the translator and press Translate.</li>
            <li>Turn on attention weights and read the table.</li>
            <li>Play the audio, then change the speed.</li>
            <li>Check History to replay older translations.</li>
          </ul>
        </GlassCard>
      </section>
    </div>
  );
}
