// Fails when a t("…") text in src/web or src/shared has no French entry in ui/i18n.ts,
// or when a Stack screen title / settings label is a bare English literal.
// Run: npm run check:i18n
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const root = new URL("../src/web/", import.meta.url).pathname;
const dict = readFileSync(join(root, "ui/i18n.ts"), "utf8");
// Only the French list: SHOWN, above it, has English for some of the same keys.
const keys = [...dict.slice(dict.indexOf("const FR:")).matchAll(/^\s*"((?:[^"\\]|\\.)*)":\s*"/gm)].map((m) => m[1]);
const fr = new Set(keys);
const dupes = keys.filter((k, i) => keys.indexOf(k) !== i);
if (dupes.length) { console.log("Duplicate French keys:", dupes); process.exit(1); }
const files = [];
function walk(d) {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(tsx?|ts)$/.test(f) && !p.endsWith("ui/i18n.ts")) files.push(p);
  }
}
walk(root);
walk(new URL("../src/shared/", import.meta.url).pathname);
const missing = new Map();
for (const p of files) {
  const s = readFileSync(p, "utf8");
  for (const m of s.matchAll(/\bt\(\s*"((?:[^"\\]|\\.)*)"/g)) if (!fr.has(m[1])) missing.set(m[1], p.replace(root, ""));
  for (const m of s.matchAll(/options=\{\{[^}]*\btitle:\s*"([^"]+)"/g)) if (!fr.has(m[1]) && m[1] !== "Coilà") missing.set(m[1], p.replace(root, "") + " (title)");
}
// The labels of cafés and coffees come from the backend: their names and what they mean.
const seed = readFileSync(new URL("../convex/seed.ts", import.meta.url).pathname, "utf8");
const labels = new Set([...dict.slice(dict.indexOf("const FR:")).matchAll(/"((?:[^"\\]|\\.)*)":\s*"/g)].map((m) => m[1])); // some share a line
for (const m of seed.matchAll(/name: "([^"]+)", icon: "[^"]+", description: "([^"]+)"/g)) for (const s of [m[1], m[2]]) if (!labels.has(s)) missing.set(s, "convex/seed.ts");
if (missing.size) {
  console.log(`${missing.size} text(s) with no French translation:`);
  for (const [k, f] of missing) console.log(`  ${JSON.stringify(k)}  ←  ${f}`);
  process.exit(1);
}
console.log("i18n: every t() text has a French entry.");
