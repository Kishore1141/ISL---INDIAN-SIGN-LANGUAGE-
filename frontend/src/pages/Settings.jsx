import { useEffect, useState } from "react";
import { Trash2, RotateCcw } from "lucide-react";
import { THEMES, useSettings } from "../lib/settings.jsx";
import { api } from "../lib/api.js";
import { LANGUAGES, SPEEDS, VOICES } from "../lib/constants.js";
import { Button, GlassCard, Notice, SectionHeading } from "../components/ui.jsx";

function Row({ title, hint, children }) {
  return (
    <div className="flex flex-col gap-3 border-b border-white/5 py-4 last:border-0 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="font-semibold text-slate-100">{title}</p>
        {hint ? <p className="mt-1 text-sm text-muted">{hint}</p> : null}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function Toggle({ id, checked, onChange, label }) {
  return (
    <label htmlFor={id} className="inline-flex cursor-pointer items-center gap-3">
      <input id={id} type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span className="relative h-6 w-11 rounded-full bg-slate-600 transition peer-checked:bg-gradient-to-r peer-checked:from-cyanx peer-checked:to-violetx peer-focus-visible:ring-2 peer-focus-visible:ring-cyanx">
        <span className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white transition ${checked ? "translate-x-5" : ""}`} />
      </span>
      <span className="text-sm text-slate-200">{label}</span>
    </label>
  );
}

const selectClass = "focus-ring rounded-lg border border-slate-500/40 bg-white/5 px-3 py-2 text-sm text-slate-100";

export default function Settings() {
  const { settings, update, reset } = useSettings();
  const [cameras, setCameras] = useState([]);
  const [message, setMessage] = useState("");

  useEffect(() => {
    navigator.mediaDevices?.enumerateDevices?.().then((list) => setCameras(list.filter((d) => d.kind === "videoinput"))).catch(() => {});
  }, []);

  async function clearHistory() {
    if (!window.confirm("Delete all saved translations from the server?")) return;
    try {
      await api.clearHistory();
      setMessage("History cleared.");
    } catch (e) {
      setMessage(e.message);
    }
  }

  return (
    <div className="space-y-6">
      <SectionHeading eyebrow="Settings" title="Preferences" subtitle="Saved in this browser. Your history is stored on the server only if you keep the history option on." />
      {message ? <Notice tone="info">{message}</Notice> : null}

      <GlassCard className="p-5 sm:p-6">
        <h2 className="font-display text-lg font-bold">Appearance</h2>
        <Row title="Theme" hint="Pick a colour theme. Midnight is the default.">
          <div role="radiogroup" aria-label="Theme" className="flex flex-wrap gap-2">
            {THEMES.map((t) => (
              <button key={t.id} role="radio" aria-checked={settings.theme === t.id} onClick={() => update({ theme: t.id })}
                className={`focus-ring flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold ${settings.theme === t.id ? "border-cyanx bg-cyanx/15 text-cyanx" : "border-white/10 text-slate-300 hover:border-white/30"}`}>
                <span className="flex -space-x-1" aria-hidden="true">
                  {t.swatch.map((c) => <span key={c} className="h-4 w-4 rounded-full ring-2 ring-navy-900" style={{ background: c }} />)}
                </span>
                {t.label}
              </button>
            ))}
          </div>
        </Row>
      </GlassCard>

      <GlassCard className="p-5 sm:p-6">
        <h2 className="font-display text-lg font-bold">Language and speech</h2>
        <Row title="Default output language" hint="Only English is connected in this build.">
          <select aria-label="Default output language" value={settings.language} onChange={(e) => update({ language: e.target.value })} className={selectClass}>
            {LANGUAGES.map((l) => <option key={l.code} value={l.code} disabled={!l.available} className="text-black">{l.label}{l.available ? "" : " (not connected)"}</option>)}
          </select>
        </Row>
        <Row title="Speech voice" hint="Accent of the English voice. Uses gTTS, or pyttsx3 offline.">
          <select aria-label="Speech voice" value={settings.voice} onChange={(e) => update({ voice: e.target.value })} className={selectClass}>
            {VOICES.map((v) => <option key={v} value={v} className="text-black">{v}</option>)}
          </select>
        </Row>
        <Row title="Speech speed" hint="Changes playback speed in the browser. It does not change the voice.">
          <select aria-label="Speech speed" value={settings.speed} onChange={(e) => update({ speed: Number(e.target.value) })} className={selectClass}>
            {SPEEDS.map((s) => <option key={s} value={s} className="text-black">{s}x</option>)}
          </select>
        </Row>
        <Row title="Speak automatically" hint="Play the audio as soon as a translation is ready.">
          <Toggle id="autoplay" checked={settings.autoplay} onChange={(v) => update({ autoplay: v })} label={settings.autoplay ? "On" : "Off"} />
        </Row>
      </GlassCard>

      <GlassCard className="p-5 sm:p-6">
        <h2 className="font-display text-lg font-bold">Camera</h2>
        <Row title="Camera" hint={cameras.length ? "Choose the camera used by the translator." : "No cameras listed yet. Allow camera access on the translator page first."}>
          <select aria-label="Camera" value={settings.cameraId} onChange={(e) => update({ cameraId: e.target.value })} className={selectClass} disabled={!cameras.length}>
            <option value="" className="text-black">Default camera</option>
            {cameras.map((c) => <option key={c.deviceId} value={c.deviceId} className="text-black">{c.label || "Camera"}</option>)}
          </select>
        </Row>
      </GlassCard>

      <GlassCard className="p-5 sm:p-6">
        <h2 className="font-display text-lg font-bold">Accessibility</h2>
        <Row title="Reduce motion" hint="Turns off animations and sound-wave motion.">
          <Toggle id="reduce" checked={settings.reduceMotion} onChange={(v) => update({ reduceMotion: v })} label={settings.reduceMotion ? "On" : "Off"} />
        </Row>
        <Row title="Large text" hint="Increases the base font size.">
          <Toggle id="large" checked={settings.largeText} onChange={(v) => update({ largeText: v })} label={settings.largeText ? "On" : "Off"} />
        </Row>
        <Row title="High contrast" hint="Black background with white borders.">
          <Toggle id="contrast" checked={settings.highContrast} onChange={(v) => update({ highContrast: v })} label={settings.highContrast ? "On" : "Off"} />
        </Row>
      </GlassCard>

      <GlassCard className="p-5 sm:p-6">
        <h2 className="font-display text-lg font-bold">Data and history</h2>
        <Row title="Save translations to history" hint="When off, new translations are not stored.">
          <Toggle id="savehist" checked={settings.saveHistory} onChange={(v) => update({ saveHistory: v })} label={settings.saveHistory ? "On" : "Off"} />
        </Row>
        <Row title="Clear translation history" hint="Deletes every saved translation on the server.">
          <Button variant="danger" icon={Trash2} onClick={clearHistory}>Clear history</Button>
        </Row>
        <Row title="Reset preferences" hint="Restores the defaults in this browser.">
          <Button variant="secondary" icon={RotateCcw} onClick={() => { reset(); setMessage("Preferences reset."); }}>Reset</Button>
        </Row>
      </GlassCard>
    </div>
  );
}
