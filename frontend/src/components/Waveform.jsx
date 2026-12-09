import { useReducedMotion } from "framer-motion";

// Decorative sound waves. They move only while audio is playing, and stop with reduced motion.
export default function Waveform({ active }) {
  const reduce = useReducedMotion();
  const bars = Array.from({ length: 28 });
  return (
    <div className="flex h-12 items-center justify-center gap-1" aria-hidden="true">
      {bars.map((_, i) => (
        <span
          key={i}
          className="w-1 origin-center rounded-full bg-gradient-to-t from-cyanx to-violetx"
          style={{
            height: `${28 + ((i * 37) % 60)}%`,
            opacity: active ? 1 : 0.35,
            animation: active && !reduce ? `wave ${0.7 + (i % 5) * 0.12}s ease-in-out ${i * 0.04}s infinite` : "none",
            transform: active && !reduce ? undefined : "scaleY(.4)",
          }}
        />
      ))}
    </div>
  );
}
