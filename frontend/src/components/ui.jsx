import { useCallback } from "react";
import { motion, useReducedMotion } from "framer-motion";

// Shared, small building blocks. Motion respects the user's reduced-motion setting.

const FROM = {
  up: { opacity: 0, y: 22 },
  down: { opacity: 0, y: -22 },
  left: { opacity: 0, x: -36 },
  right: { opacity: 0, x: 36 },
  zoom: { opacity: 0, scale: 0.92 },
};

export function Reveal({ children, delay = 0, className = "", as = "div", from = "up" }) {
  const reduce = useReducedMotion();
  const Tag = motion[as] || motion.div;
  return (
    <Tag
      className={className}
      initial={reduce ? false : FROM[from] || FROM.up}
      whileInView={{ opacity: 1, y: 0, x: 0, scale: 1 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.6, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </Tag>
  );
}

export function GlassCard({ children, className = "", glow = false, as = "section", ...rest }) {
  const reduce = useReducedMotion();
  const Tag = motion[as] || motion.section;
  return (
    <Tag
      className={`glass rounded-2xl shadow-glass ${glow ? "glow-border" : ""} ${className}`}
      initial={reduce ? false : { opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      {...rest}
    >
      {children}
    </Tag>
  );
}

// A soft circle that grows from the click point.
export function ripple(e) {
  const el = e.currentTarget;
  if (el.disabled || document.documentElement.classList.contains("reduce-motion")) return;
  const r = el.getBoundingClientRect();
  const size = Math.max(r.width, r.height) * 2;
  const dot = document.createElement("span");
  dot.className = "ripple-dot";
  dot.style.cssText = `width:${size}px;height:${size}px;left:${e.clientX - r.left - size / 2}px;top:${e.clientY - r.top - size / 2}px`;
  el.appendChild(dot);
  dot.addEventListener("animationend", () => dot.remove());
}

export function Button({ children, variant = "primary", className = "", icon: Icon, size = "md", ...rest }) {
  const base =
    "focus-ring inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition " +
    "disabled:cursor-not-allowed disabled:opacity-50 active:scale-[.98] hover:brightness-110";
  const sizes = { sm: "px-3 py-1.5 text-sm min-h-[36px]", md: "px-4 py-2.5 text-sm min-h-[44px]", lg: "px-6 py-3.5 text-base min-h-[52px]" };
  const variants = {
    primary: "bg-gradient-to-r from-cyanx to-violetx text-navy-900 shadow-glow",
    secondary: "glass text-slate-100 hover:border-cyanx/50",
    ghost: "text-cyanx hover:bg-cyanx/10",
    danger: "bg-red-500/90 text-white",
  };
  return (
    <button className={`${base} relative overflow-hidden ${sizes[size]} ${variants[variant]} ${className}`} {...rest} onPointerDown={(e) => { ripple(e); rest.onPointerDown?.(e); }}>
      {Icon ? <Icon size={18} aria-hidden="true" /> : null}
      {children}
    </button>
  );
}

export function StatusPill({ tone = "neutral", children }) {
  const tones = {
    neutral: "bg-slate-500/15 text-slate-300 border-slate-400/20",
    ok: "bg-emeraldx/15 text-emeraldx border-emeraldx/30",
    warn: "bg-amber-400/15 text-amber-300 border-amber-400/30",
    info: "bg-cyanx/15 text-cyanx border-cyanx/30",
    error: "bg-red-500/15 text-red-300 border-red-400/30",
  };
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${tones[tone]}`}>
      {children}
    </span>
  );
}

export function Notice({ tone = "info", title, children }) {
  const tones = {
    info: "border-cyanx/30 bg-cyanx/10",
    warn: "border-amber-400/30 bg-amber-400/10",
    error: "border-red-400/30 bg-red-500/10",
    ok: "border-emeraldx/30 bg-emeraldx/10",
  };
  return (
    <div role={tone === "error" ? "alert" : "status"} className={`rounded-xl border px-4 py-3 text-sm ${tones[tone]}`}>
      {title ? <p className="font-semibold">{title}</p> : null}
      <div className="text-slate-300">{children}</div>
    </div>
  );
}

export function Chip({ children, className = "", ...rest }) {
  return (
    <span className={`inline-flex items-center rounded-lg border border-cyanx/25 bg-cyanx/10 px-3 py-1.5 font-mono text-sm text-cyanx ${className}`} {...rest}>
      {children}
    </span>
  );
}

export function SectionHeading({ eyebrow, title, subtitle, align = "left" }) {
  return (
    <div className={`max-w-2xl ${align === "center" ? "mx-auto text-center" : ""}`}>
      {eyebrow ? <p className="font-jakarta text-xs font-semibold uppercase tracking-[.2em] text-cyanx">{eyebrow}</p> : null}
      <h2 className="mt-2 font-display text-3xl font-extrabold tracking-tight sm:text-4xl">{title}</h2>
      {subtitle ? <p className="mt-3 text-base leading-relaxed text-muted">{subtitle}</p> : null}
    </div>
  );
}

export function PageMotion({ children }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reduce ? undefined : { opacity: 0, y: -8 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}
