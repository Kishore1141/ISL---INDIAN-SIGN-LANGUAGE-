// Checks that every relative import in frontend/src points to a file that exists.
// Run with: npm run lint:imports
import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "src");
const pattern = /from\s+["'](\.{1,2}\/[^"']+)["']/g;
let problems = 0;

function walk(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else if (/\.(jsx?|tsx?)$/.test(name)) check(path);
  }
}

function check(file) {
  const source = readFileSync(file, "utf8");
  for (const match of source.matchAll(pattern)) {
    const target = resolve(dirname(file), match[1]);
    const candidates = [target, `${target}.js`, `${target}.jsx`, join(target, "index.js"), join(target, "index.jsx")];
    if (!candidates.some((c) => existsSync(c) && statSync(c).isFile())) {
      problems += 1;
      console.error(`Missing import in ${file}: ${match[1]}`);
    }
  }
}

walk(root);
if (problems) {
  console.error(`${problems} broken import(s).`);
  process.exit(1);
}
console.log("All relative imports resolve.");
