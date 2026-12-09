import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "../lib/api.js";
import { COMMON_GLOSSES, EXAMPLE_GLOSSES } from "../lib/constants.js";
import { Chip } from "./ui.jsx";

// Gloss entry with autocomplete from the real vocabulary, tap-to-add chips and example phrases.
export default function GlossInput({ value, onChange, onSubmit, disabled, id = "gloss-input" }) {
  const [vocab, setVocab] = useState([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const listRef = useRef(null);

  useEffect(() => {
    api.vocab().then((v) => setVocab(Array.isArray(v) ? v : [])).catch(() => setVocab([]));
  }, []);

  const prefix = (value.split(/\s+/).pop() || "").toUpperCase();
  const suggestions = useMemo(() => {
    if (!prefix) return [];
    return vocab.filter((t) => t.startsWith(prefix) && t !== prefix).slice(0, 8);
  }, [prefix, vocab]);
  const showList = open && suggestions.length > 0 && !disabled;
  const availableCommon = COMMON_GLOSSES.filter((g) => vocab.includes(g));

  function pick(token) {
    const parts = value.trim().split(/\s+/).filter(Boolean);
    if (parts.length && parts[parts.length - 1].toUpperCase() === prefix) parts.pop();
    parts.push(token);
    onChange(parts.join(" ") + " ");
    setOpen(false);
    setActive(-1);
  }
  function addToken(token) {
    onChange([...value.trim().split(/\s+/).filter(Boolean), token].join(" ") + " ");
  }

  return (
    <div className="space-y-3">
      <div className="relative">
        <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-slate-200">
          Gloss sequence <span className="text-muted">(signing order)</span>
        </label>
        <input
          id={id}
          type="text"
          value={value}
          disabled={disabled}
          autoComplete="off"
          spellCheck={false}
          placeholder="e.g. TOMORROW ME LUDHIANA GO"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={showList}
          aria-controls={`${id}-list`}
          aria-activedescendant={active >= 0 ? `${id}-opt-${active}` : undefined}
          onChange={(e) => { onChange(e.target.value.toUpperCase()); setOpen(true); setActive(-1); }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 120)}
          onKeyDown={(e) => {
            if (showList && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
              e.preventDefault();
              setActive((i) => (i + (e.key === "ArrowDown" ? 1 : -1) + suggestions.length) % suggestions.length);
            } else if (e.key === "Enter") {
              e.preventDefault();
              if (showList && active >= 0) pick(suggestions[active]);
              else onSubmit && onSubmit();
            } else if (e.key === "Escape") {
              setOpen(false);
            }
          }}
          className="focus-ring w-full rounded-xl border border-slate-500/30 bg-white/70 px-4 py-3 font-mono text-base tracking-wide text-slate-900 placeholder:text-slate-500 disabled:opacity-60 dark:bg-navy-950/60 dark:text-white"
        />
        {showList ? (
          <ul
            id={`${id}-list`}
            role="listbox"
            ref={listRef}
            className="glass absolute left-0 right-0 top-full z-20 mt-2 max-h-64 overflow-auto rounded-xl p-1"
          >
            {suggestions.map((t, i) => (
              <li
                key={t}
                id={`${id}-opt-${i}`}
                role="option"
                aria-selected={i === active}
                onMouseDown={(e) => { e.preventDefault(); pick(t); }}
                className={`cursor-pointer rounded-lg px-3 py-2 font-mono text-sm ${i === active ? "bg-cyanx/15 text-cyanx" : "text-slate-200 hover:bg-white/5"}`}
              >
                {t}
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      {availableCommon.length ? (
        <div className="flex flex-wrap gap-2" aria-label="Tap a sign to add it">
          {availableCommon.map((g) => (
            <button
              key={g}
              type="button"
              disabled={disabled}
              onClick={() => addToken(g)}
              className="focus-ring rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 font-mono text-xs text-slate-200 hover:border-cyanx/50 disabled:opacity-50"
            >
              {g}
            </button>
          ))}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-muted">Examples</span>
        {EXAMPLE_GLOSSES.map((g) => (
          <button
            key={g}
            type="button"
            disabled={disabled}
            onClick={() => { onChange(g); onSubmit && onSubmit(g); }}
            className="focus-ring rounded-full border border-white/10 px-3 py-1 font-mono text-xs text-slate-300 hover:border-violetx/60 disabled:opacity-50"
          >
            {g}
          </button>
        ))}
      </div>
      {value.trim() ? (
        <div className="flex flex-wrap gap-2" aria-label="Sign sequence">
          {value.trim().split(/\s+/).map((g, i) => <Chip key={`${g}-${i}`}>{g}</Chip>)}
        </div>
      ) : null}
    </div>
  );
}
