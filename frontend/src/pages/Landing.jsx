import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion, useReducedMotion, animate, useScroll, useTransform } from "framer-motion";
import { ArrowRight, Brain, Eye, Gauge, History, Languages, Mic, Play, Sparkles, Waves, Hand } from "lucide-react";
import { Button, GlassCard, Reveal, SectionHeading, StatusPill } from "../components/ui.jsx";
import Waveform from "../components/Waveform.jsx";
import Hero3D from "../components/Hero3D.jsx";
import Tilt from "../components/Tilt.jsx";
import DragStrip from "../components/DragStrip.jsx";
import ClipModal from "../components/ClipModal.jsx";
import { plainEnglish } from "../lib/english.js";
import { api } from "../lib/api.js";

const FEATURES = [
  { icon: Eye, title: "ISL Sign Recognition", text: "Hand tracking in the browser captures sign movement, and the closest filed clip becomes the gloss. Accuracy is not measured yet, and you can teach the site corrections.", status: ["info", "Experimental"] },
  { icon: Languages, title: "Gloss-to-Sentence Translation", text: "A trained seq2seq model turns gloss sequences into grammatical English sentences.", status: ["ok", "Live"] },
  { icon: Brain, title: "Attention-Based AI", text: "See which signs the model looked at for each English word, using the model's measured attention weights.", status: ["ok", "Live"] },
  { icon: Mic, title: "Text-to-Speech", text: "Natural English speech with gTTS, and an offline pyttsx3 fallback, cached for fast replay.", status: ["ok", "Live"] },
  { icon: Gauge, title: "Multilingual Support", text: "Hindi, Telugu, Tamil and other languages are planned. They need translation and speech backends first.", status: ["neutral", "Planned"] },
  { icon: History, title: "Translation History", text: "Every saved translation is stored in a local database, with search, filters and export.", status: ["ok", "Live"] },
];

const STEPS = [
  { n: 1, title: "Capture Sign Language", text: "The camera watches the signer. Hand landmarks are drawn on the preview." },
  { n: 2, title: "Recognize Sign Glosses", text: "Each sign becomes a gloss token, for example TOMORROW or ME." },
  { n: 3, title: "Generate Natural Sentences", text: "The seq2seq model with attention writes a grammatical English sentence." },
  { n: 4, title: "Convert Text into Speech", text: "The sentence is read aloud with a natural English voice." },
];

function Counter({ to, suffix = "" }) {
  const reduce = useReducedMotion();
  const [val, setVal] = useState(reduce ? to : 0);
  useEffect(() => {
    if (reduce) return;
    const controls = animate(0, to, { duration: 1.6, ease: "easeOut", onUpdate: (v) => setVal(Math.round(v)) });
    return () => controls.stop();
  }, [to, reduce]);
  return <span>{val.toLocaleString()}{suffix}</span>;
}

function SignIllustration() {
  const reduce = useReducedMotion();
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[460px]" aria-hidden="true">
      <Hero3D fallback={<>
      <motion.div className="absolute inset-6 rounded-full bg-gradient-to-br from-cyanx/25 via-violetx/20 to-emeraldx/20 blur-3xl" animate={reduce ? undefined : { scale: [1, 1.08, 1] }} transition={{ duration: 7, repeat: Infinity }} />
      {[0, 1, 2].map((i) => (
        <motion.div
          key={i}
          className="absolute inset-0 m-auto rounded-full border border-cyanx/30"
          style={{ width: `${55 + i * 18}%`, height: `${55 + i * 18}%` }}
          animate={reduce ? undefined : { rotate: i % 2 ? 360 : -360 }}
          transition={{ duration: 18 + i * 6, repeat: Infinity, ease: "linear" }}
        />
      ))}
      <div className="absolute left-1/2 top-1/2 grid -translate-x-1/2 -translate-y-1/2 place-items-center rounded-3xl bg-gradient-to-br from-cyanx to-violetx p-6 text-navy-900 shadow-glow">
        <Hand size={64} strokeWidth={1.6} />
      </div>
      </>} />
      <motion.div drag dragSnapToOrigin dragElastic={0.5} whileDrag={{ scale: 1.06, zIndex: 20 }} whileHover={{ scale: 1.03 }} className="glass grab absolute left-[0%] top-[2%] z-10 rounded-2xl p-4 shadow-glass">
        <p className="font-mono text-xs text-cyanx">GLOSS</p>
        <p className="font-mono text-sm">TOMORROW ME LUDHIANA GO</p>
      </motion.div>
      <motion.div drag dragSnapToOrigin dragElastic={0.5} whileDrag={{ scale: 1.06, zIndex: 20 }} whileHover={{ scale: 1.03 }} className="glass grab absolute bottom-[4%] right-[0%] z-10 max-w-[230px] rounded-2xl p-4 shadow-glass">
        <p className="text-xs text-violetx">SENTENCE</p>
        <p className="text-sm">I am going to Ludhiana tomorrow.</p>
      </motion.div>
    </div>
  );
}

function SignLibrary() {
  const [glosses, setGlosses] = useState([]);
  const [open, setOpen] = useState(null);
  const navigate = useNavigate();
  useEffect(() => {
    let live = true;
    api.videos().then((d) => { if (live) setGlosses(d.glosses || []); }).catch(() => {});
    return () => { live = false; };
  }, []);
  if (!glosses.length) return null;
  return (
    <section className="mx-auto max-w-7xl px-4 pb-20 lg:px-8" aria-labelledby="library-title">
      <Reveal><SectionHeading eyebrow="Sign library" title={<span id="library-title">{glosses.length} signs filed for training</span>} subtitle="Drag the strip sideways. Click a word to watch its clip." /></Reveal>
      <Reveal from="zoom" className="mt-8">
        <DragStrip>
          {glosses.map((g) => (
            <button
              key={g.gloss}
              type="button"
              onClick={() => setOpen(g)}
              className="focus-ring glass shrink-0 rounded-xl px-4 py-3 text-left transition hover:-translate-y-1 hover:border-cyanx/50"
            >
              <span className="block text-sm font-semibold text-cyanx">{plainEnglish(g.english)}</span>
              <span className="mt-0.5 block text-xs text-muted">{g.clips} clip{g.clips === 1 ? "" : "s"}</span>
            </button>
          ))}
        </DragStrip>
      </Reveal>
      <ClipModal sign={open} onClose={() => setOpen(null)} onOpenText={(g) => navigate("/text", { state: { gloss: g.gloss } })} />
    </section>
  );
}

export default function Landing() {
  const reduce = useReducedMotion();
  const heroRef = useRef(null);
  const { scrollYProgress } = useScroll({ target: heroRef, offset: ["start start", "end start"] });
  const textY = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : 90]);
  const textFade = useTransform(scrollYProgress, [0, 0.8], [1, reduce ? 1 : 0.25]);
  const artY = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : -60]);
  return (
    <div>
      {/* Hero */}
      <section ref={heroRef} className="relative overflow-hidden">
        <div className="ambient absolute inset-0 -z-10" />
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 pb-20 pt-16 lg:grid-cols-2 lg:px-8 lg:pb-28 lg:pt-24">
          <motion.div style={{ y: textY, opacity: textFade }}>
            <Reveal>
              <StatusPill tone="info"><Sparkles size={12} aria-hidden="true" /> AI-powered sign language translation</StatusPill>
            </Reveal>
            <Reveal delay={0.05}>
              <h1 className="mt-6 font-display text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl">
                Breaking Communication Barriers with <span className="text-gradient">AI</span>
              </h1>
            </Reveal>
            <Reveal delay={0.12}>
              <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted">
                Transform Indian Sign Language into meaningful text and natural speech using intelligent AI-powered translation.
              </p>
            </Reveal>
            <Reveal delay={0.18} className="mt-9 flex flex-wrap gap-3">
              <Link to="/text"><Button size="lg" icon={ArrowRight}>Start Translating</Button></Link>
              <a href="#features"><Button size="lg" variant="secondary" icon={Sparkles}>Explore Features</Button></a>
            </Reveal>
            <Reveal delay={0.24} className="mt-8 flex items-center gap-4 text-sm text-muted">
              <Waves size={18} className="text-cyanx" aria-hidden="true" />
              <span>Animated sound waves</span>
              <div className="w-40"><Waveform active /></div>
            </Reveal>
          </motion.div>
          <motion.div style={{ y: artY }}>
            <Reveal delay={0.1} from="zoom"><SignIllustration /></Reveal>
            <p className="mt-3 text-center text-xs text-muted">Drag the hand to turn it. Click it to make it wave. Drag the cards too.</p>
          </motion.div>
        </div>
      </section>

      {/* Live demo preview (illustrative example, not a live result) */}
      <section className="mx-auto max-w-5xl px-4 pb-20 lg:px-8" aria-labelledby="demo-title">
        <Reveal>
          <GlassCard glow className="p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="demo-title" className="font-display text-xl font-bold">Live demo preview</h2>
              <StatusPill tone="neutral">Example output</StatusPill>
            </div>
            <div className="mt-6 grid gap-6 md:grid-cols-[1.1fr_1fr]">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-muted">ISL Gloss</p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {["HELLO", "HOW", "YOU"].map((g, i) => (
                    <motion.span key={g} initial={{ opacity: 0, scale: 0.9 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ once: true }} transition={{ delay: i * 0.15 }} className="rounded-lg border border-cyanx/30 bg-cyanx/10 px-3 py-2 font-mono text-sm text-cyanx">
                      {g}{i < 2 ? <span className="ml-2 text-muted">→</span> : null}
                    </motion.span>
                  ))}
                </div>
                <p className="mt-6 text-xs font-semibold uppercase tracking-wider text-muted">Translated Text</p>
                <p className="mt-2 font-display text-2xl font-bold">"Hello, how are you?"</p>
              </div>
              <div className="flex flex-col justify-between rounded-2xl border border-white/10 bg-navy-950/50 p-5">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted">Audio</p>
                  <Waveform active />
                </div>
                <Link to="/text" className="mt-4"><Button variant="secondary" icon={Play} className="w-full">Play Translation</Button></Link>
              </div>
            </div>
            <p className="mt-6 text-xs text-muted">This is an example of the output format. Try the Live Translator for real results.</p>
          </GlassCard>
        </Reveal>
      </section>

      <SignLibrary />

      {/* Statistics: no accuracy claims */}
      <section className="mx-auto max-w-7xl px-4 pb-20 lg:px-8" aria-labelledby="stats-title">
        <h2 id="stats-title" className="sr-only">Project at a glance</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: Eye, label: "AI-powered sign recognition", value: <>Hand tracking</>, note: "Classifier in training" },
            { icon: Gauge, label: "Real-time communication assistance", value: "Live", note: "Translation and speech in one flow" },
            { icon: Languages, label: "Multilingual translation support", value: "English", note: "More languages planned" },
            { icon: Mic, label: "Accessible communication experience", value: <>Speech</>, note: "Cached, replayable audio" },
          ].map((s, i) => (
            <Reveal key={s.label} delay={i * 0.06}>
              <GlassCard className="h-full p-5">
                <s.icon size={20} className="text-cyanx" aria-hidden="true" />
                <p className="mt-4 font-display text-2xl font-extrabold">{s.value}</p>
                <p className="mt-1 text-sm font-semibold text-slate-200">{s.label}</p>
                <p className="mt-2 text-xs text-muted">{s.note}</p>
              </GlassCard>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Features */}
      <section id="features" className="mx-auto max-w-7xl scroll-mt-24 px-4 pb-20 lg:px-8" aria-labelledby="features-title">
        <Reveal><SectionHeading eyebrow="Features" title={<span id="features-title">Everything the translator does, and what is next</span>} subtitle="Each feature is labeled with its real status, so nothing is presented as finished when it is not." /></Reveal>
        <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f, i) => (
            <Reveal key={f.title} delay={i * 0.05}>
              <Tilt>
                <GlassCard className="h-full p-6">
                  <span className="grid h-11 w-11 place-items-center rounded-xl bg-gradient-to-br from-cyanx/25 to-violetx/25 text-cyanx"><f.icon size={20} aria-hidden="true" /></span>
                  <h3 className="mt-5 font-display text-lg font-bold">{f.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{f.text}</p>
                  <div className="mt-4"><StatusPill tone={f.status[0]}>{f.status[1]}</StatusPill></div>
                </GlassCard>
              </Tilt>
            </Reveal>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section className="mx-auto max-w-7xl px-4 pb-20 lg:px-8" aria-labelledby="how-title">
        <Reveal><SectionHeading eyebrow="How it works" title={<span id="how-title">From signing to speech in four steps</span>} /></Reveal>
        <ol className="relative mt-12 grid gap-6 md:grid-cols-4">
          <svg className="absolute left-[12%] right-[12%] top-7 hidden h-2 w-[76%] md:block" aria-hidden="true" preserveAspectRatio="none" viewBox="0 0 100 4">
            <motion.line x1="0" y1="2" x2="100" y2="2" stroke="url(#flow)" strokeWidth="1.2" strokeDasharray="2 2" initial={{ pathLength: 0 }} whileInView={{ pathLength: 1 }} viewport={{ once: true }} transition={{ duration: 1.2 }} />
            <defs><linearGradient id="flow" x1="0" x2="1"><stop offset="0" style={{ stopColor: "rgb(var(--accent))" }} /><stop offset="1" style={{ stopColor: "rgb(var(--accent-2))" }} /></linearGradient></defs>
          </svg>
          {STEPS.map((s, i) => (
            <Reveal key={s.n} delay={i * 0.12} as="li" className="relative">
              <div className="relative z-10 grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-cyanx to-violetx font-display text-lg font-extrabold text-navy-900 shadow-glow">{s.n}</div>
              <h3 className="mt-5 font-display text-lg font-bold">{s.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{s.text}</p>
            </Reveal>
          ))}
        </ol>
      </section>

      {/* CTA */}
      <section className="mx-auto max-w-5xl px-4 pb-24 lg:px-8">
        <Reveal>
          <GlassCard glow className="p-8 text-center sm:p-12">
            <h2 className="font-display text-3xl font-extrabold">Try the translator now</h2>
            <p className="mx-auto mt-3 max-w-xl text-muted">Type a gloss sequence, get an English sentence with attention, and hear it spoken.</p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link to="/text"><Button size="lg" icon={ArrowRight}>Open Translator</Button></Link>
              <Link to="/about"><Button size="lg" variant="secondary">Read the model details</Button></Link>
            </div>
          </GlassCard>
        </Reveal>
      </section>
    </div>
  );
}
