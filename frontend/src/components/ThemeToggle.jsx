import { Palette } from "lucide-react";
import { THEMES, useSettings } from "../lib/settings.jsx";

// One button that steps through the themes. The full picker lives in Settings.
export default function ThemeToggle() {
  const { settings, update } = useSettings();
  const i = Math.max(0, THEMES.findIndex((t) => t.id === settings.theme));
  const next = THEMES[(i + 1) % THEMES.length];
  return (
    <button
      type="button"
      onClick={() => update({ theme: next.id })}
      aria-label={`Theme: ${THEMES[i].label}. Switch to ${next.label}`}
      title={`Theme: ${THEMES[i].label}`}
      className="focus-ring glass flex h-10 items-center gap-2 rounded-xl px-3 text-slate-200 transition hover:border-cyanx/50"
    >
      <Palette size={18} aria-hidden="true" />
      <span className="hidden text-xs font-semibold sm:inline">{THEMES[i].label}</span>
    </button>
  );
}
