import { useEffect, useRef } from "react";

// A horizontal strip you can drag with the mouse (or swipe on touch). It glides on after
// you let go and drifts slowly by itself until you touch it. A click that follows a drag
// is swallowed so dragging never opens a chip by accident.
export default function DragStrip({ children, className = "", drift = 0.35 }) {
  const ref = useRef(null);
  const s = useRef({ down: false, x: 0, v: 0, moved: 0, paused: false });

  useEffect(() => {
    const el = ref.current;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.classList.contains("reduce-motion");
    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const st = s.current;
      if (st.down) return;
      if (Math.abs(st.v) > 0.05) { el.scrollLeft -= st.v; st.v *= 0.94; }
      else if (!reduce && !st.paused && drift) {
        el.scrollLeft += drift;
        if (el.scrollLeft >= el.scrollWidth - el.clientWidth - 1) el.scrollLeft = 0;
      }
    };
    raf = requestAnimationFrame(loop);
    const pause = () => { s.current.paused = true; };
    const resume = () => { s.current.paused = false; };
    el.addEventListener("pointerenter", pause);
    el.addEventListener("pointerleave", resume);
    el.addEventListener("focusin", pause);
    el.addEventListener("focusout", resume);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener("pointerenter", pause); el.removeEventListener("pointerleave", resume);
      el.removeEventListener("focusin", pause); el.removeEventListener("focusout", resume);
    };
  }, [drift]);

  const down = (e) => {
    if (e.pointerType === "touch") return; // touch already scrolls natively
    const st = s.current;
    st.down = true; st.x = e.clientX; st.v = 0; st.moved = 0; st.captured = false;
  };
  const move = (e) => {
    const st = s.current;
    if (!st.down) return;
    const dx = e.clientX - st.x;
    st.x = e.clientX; st.v = dx; st.moved += Math.abs(dx);
    if (st.moved > 5 && !st.captured) { // only a real drag grabs the pointer, so plain clicks still reach the chips
      st.captured = true;
      ref.current.setPointerCapture?.(e.pointerId);
      ref.current.style.cursor = "grabbing";
    }
    if (st.captured) ref.current.scrollLeft -= dx;
  };
  const up = () => {
    s.current.down = false;
    ref.current.style.cursor = "";
  };
  const click = (e) => { if (s.current.moved > 5) { e.preventDefault(); e.stopPropagation(); s.current.moved = 0; } };

  return (
    <div
      ref={ref}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      onClickCapture={click}
      className={`scroll-thin flex cursor-grab select-none gap-3 overflow-x-auto pb-3 ${className}`}
      style={{ touchAction: "pan-x pan-y" }}
    >
      {children}
    </div>
  );
}
