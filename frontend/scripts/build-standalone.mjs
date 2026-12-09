// Builds the one-file website (isl-voice-standalone.html) with the text model, recognizer and clips inside.
// Usage: npm run build:standalone
import { build } from "vite";
import { readFileSync, writeFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
process.env.VITE_STANDALONE = "1";
const out = join(root, "dist-standalone");
await build({ root, logLevel: "warn", build: { outDir: out, emptyOutDir: true } });

let html = readFileSync(join(out, "index.html"), "utf8");
const js = readFileSync(join(out, "assets", /src="\/assets\/([^"]+\.js)"/.exec(html)[1]), "utf8").replaceAll("</script", "<\\/script");
const css = readFileSync(join(out, "assets", /href="\/assets\/([^"]+\.css)"/.exec(html)[1]), "utf8");
html = html.replace(/\s*<script type="module"[^>]*><\/script>/, "").replace(/\s*<link rel="stylesheet"[^>]*>/, "");
html = html.replace("</head>", () => `<style>${css}</style>\n</head>`).replace("</body>", () => `<script type="module">${js}</script>\n</body>`);
const target = join(root, "..", "isl-voice-standalone.html");
writeFileSync(target, html);
rmSync(out, { recursive: true, force: true });
console.log(`Wrote ${target} (${(html.length / 1e6).toFixed(1)} MB)`);
