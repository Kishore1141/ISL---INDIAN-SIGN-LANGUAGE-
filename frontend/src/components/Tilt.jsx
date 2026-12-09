import { useRef } from "react";

// Wrap a card to give it a 3D tilt that follows the pointer. Touch and
// reduced-motion users get a flat card.
export default function Tilt({ children, className = "", max = 7 }) {
  const ref = useRef(null);
  const off = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.classList.contains("reduce-motion");
  function move(e) {
    if (off() || e.pointerType === "touch") return;
    const el = ref.current, r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
    el.style.transform = `rotateX(${(-y * max).toFixed(2)}deg) rotateY(${(x * max).toFixed(2)}deg) translateZ(0)`;
  }
  function leave() { if (ref.current) ref.current.style.transform = ""; }
  return (
    <div className="tilt-scene h-full">
      <div ref={ref} onPointerMove={move} onPointerLeave={leave} className={`tilt-card h-full ${className}`}>{children}</div>
    </div>
  );
}
