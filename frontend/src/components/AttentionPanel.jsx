import { motion, useReducedMotion } from "framer-motion";
import { StatusPill } from "./ui.jsx";

// Shows real attention weights when the backend returns them. Without them, the grid is labeled as illustrative.
export default function AttentionPanel({ attention }) {
  const reduce = useReducedMotion();
  if (!attention || !attention.weights?.length) {
    const cols = ["ME", "WANT", "WATER"];
    const rows = ["I", "want", "water", "."];
    return (
      <div>
        <div className="mb-3 flex items-center justify-between gap-3">
          <p className="font-display text-sm font-bold">Attention visualization</p>
          <StatusPill tone="warn">Illustrative only</StatusPill>
        </div>
        <div className="overflow-x-auto">
          <table className="mx-auto border-separate border-spacing-1 text-xs" aria-label="Illustrative attention example, not model output">
            <thead>
              <tr><th scope="col" className="p-1 text-muted">English / Sign</th>{cols.map((c) => <th key={c} scope="col" className="p-1 font-mono text-slate-300">{c}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r}>
                  <th scope="row" className="p-1 text-right font-mono text-slate-300">{r}</th>
                  {cols.map((c, j) => {
                    const v = ((i + 1) * (j + 2) * 17) % 100 / 100;
                    return (
                      <td key={c} className="p-0">
                        <motion.div
                          className="h-9 w-16 rounded-md"
                          style={{ background: `rgba(53,214,245,${0.12 + v * 0.8})` }}
                          initial={reduce ? false : { opacity: 0 }}
                          animate={{ opacity: 1 }}
                          transition={{ delay: 0.05 * (i + j) }}
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-muted">Shape of the visualization only. Translate a sentence with "Show attention" turned on to see the model's real weights.</p>
      </div>
    );
  }
  const { source, target, weights } = attention;
  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="font-display text-sm font-bold">Attention weights (measured)</p>
        <StatusPill tone="ok">Model output</StatusPill>
      </div>
      <div className="overflow-x-auto">
        <table className="mx-auto border-separate border-spacing-1 text-xs" aria-label="Attention weights from the model">
          <thead>
            <tr>
              <th scope="col" className="p-1 text-muted">English / Sign</th>
              {source.map((s, i) => <th key={`${s}-${i}`} scope="col" className="p-1 font-mono text-slate-300">{s}</th>)}
            </tr>
          </thead>
          <tbody>
            {weights.map((row, i) => (
              <tr key={i}>
                <th scope="row" className="p-1 text-right font-mono text-slate-300">{target[i]}</th>
                {row.map((w, j) => (
                  <td key={j} className="p-0">
                    <div
                      className="grid h-9 w-16 place-items-center rounded-md font-mono text-[11px]"
                      style={{ background: `rgba(146,117,255,${Math.max(0.08, w)})`, color: w > 0.55 ? "#fff" : "#e2e8f0" }}
                      title={`${target[i]} ← ${source[j]}: ${w.toFixed(2)}`}
                    >
                      {w.toFixed(2)}
                    </div>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-muted">Each row is an English word. Brighter cells mean the model relied more on that sign when writing the word.</p>
    </div>
  );
}
