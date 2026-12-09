import { motion, useReducedMotion } from "framer-motion";

// Animated mark: an open hand made of five strokes with a signal arc.
export default function Logo({ size = 36 }) {
  const reduce = useReducedMotion();
  return (
    <div className="flex items-center gap-2.5" aria-label="ISL-Voice home">
      <motion.svg
        width={size}
        height={size}
        viewBox="0 0 48 48"
        fill="none"
        aria-hidden="true"
        animate={reduce ? undefined : { rotate: [0, -6, 6, 0] }}
        transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
      >
        <defs>
          <linearGradient id="logoGrad" x1="0" y1="0" x2="48" y2="48">
            <stop offset="0" style={{ stopColor: "rgb(var(--accent))" }} />
            <stop offset="1" style={{ stopColor: "rgb(var(--accent-2))" }} />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="44" height="44" rx="14" fill="url(#logoGrad)" opacity=".18" />
        <path d="M17 31V15a2.5 2.5 0 015 0v9M22 22v-6a2.5 2.5 0 015 0v6M27 22v-4a2.5 2.5 0 015 0v8c0 6-3.5 9-8 9-3.5 0-5.5-2-7-5l-3-6a2.5 2.5 0 014-2.8L22 26"
          stroke="url(#logoGrad)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M37 14c1.6 2 1.6 6 0 8M40.5 10.5c2.8 3.4 2.8 9.6 0 13" style={{ stroke: "rgb(var(--accent))" }} strokeWidth="2" strokeLinecap="round" />
      </motion.svg>
      <span className="font-display text-xl font-extrabold tracking-tight">
        ISL<span className="text-gradient">-Voice</span>
      </span>
    </div>
  );
}
