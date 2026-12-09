import { createContext, useContext, useEffect, useMemo, useState } from "react";

// Settings and theme live in localStorage. Nothing here is sent to the server.
const KEY = "isl-voice-settings";
const DEFAULTS = {
  theme: "dark",
  language: "en",
  voice: "English (US)",
  speed: 1,
  cameraId: "",
  autoplay: false,
  reduceMotion: false,
  largeText: false,
  highContrast: false,
  saveHistory: true,
};

export const THEMES = [
  { id: "dark", label: "Midnight", swatch: ["#35D6F5", "#9275FF", "#20C997"] },
  { id: "aurora", label: "Aurora", swatch: ["#34D399", "#22D3EE", "#BEF264"] },
  { id: "sunset", label: "Sunset", swatch: ["#FB923C", "#F472B6", "#FACC15"] },
  { id: "royal", label: "Royal", swatch: ["#A78BFA", "#60A5FA", "#34D399"] },
  { id: "light", label: "Light", swatch: ["#0891B2", "#6D4AF0", "#0D946B"] },
];
const THEME_IDS = THEMES.map((t) => t.id);

const SettingsContext = createContext(null);

function load() {
  try {
    const saved = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || "{}") };
    if (!THEME_IDS.includes(saved.theme)) saved.theme = DEFAULTS.theme;
    return saved;
  } catch {
    return DEFAULTS;
  }
}

export function SettingsProvider({ children }) {
  const [settings, setSettings] = useState(load);

  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* storage blocked */ }
    const root = document.documentElement;
    root.dataset.theme = settings.theme;
    root.classList.toggle("dark", settings.theme !== "light");
    root.classList.toggle("light", settings.theme === "light");
    root.classList.toggle("reduce-motion", settings.reduceMotion);
    root.classList.toggle("large-text", settings.largeText);
    root.classList.toggle("high-contrast", settings.highContrast);
  }, [settings]);

  const value = useMemo(() => ({
    settings,
    update: (patch) => setSettings((s) => ({ ...s, ...patch })),
    reset: () => setSettings(DEFAULTS),
  }), [settings]);

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error("useSettings must be used inside SettingsProvider");
  return ctx;
}
