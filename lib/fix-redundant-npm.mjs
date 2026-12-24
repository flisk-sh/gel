// The autofix's fixer for redundant-npm-install: drop the step, and the folder that held only its npm pin with the Dependabot entry
// that followed it (ADR 0043). Proof: read as YAML, each file is the same apart from that step and that entry.
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { parseYaml } from "./yaml-lite.mjs";
import { hitsFor } from "../guards/redundant-npm-install/index.mjs";

const PIN_FILES = new Set(["package.json", "package-lock.json", "README.md"]);
const parsed = (t) => { try { return parseYaml(t); } catch { return null; } };

/** Pure: the workflow without the steps the guard names, or null when the edit would change anything else. */
export function dropSteps(text, hits) {
  const want = parsed(text), lines = text.split("\n");
  if (!want || !hits.length) return null;
  for (const h of [...hits].sort((a, b) => b.first - a.first)) {
    want.jobs[h.job].steps.splice(h.step, 1);
    // the blank line after the step goes with it, when there is one before it too
    const blankAfter = lines[h.last + 1] === "" && (h.first === 0 || lines[h.first - 1] === "");
    lines.splice(h.first, h.last - h.first + 1 + (blankAfter ? 1 : 0));
  }
  const out = lines.join("\n");
  return isDeepStrictEqual(parsed(out), want) ? out : null;
}

/** Pure: a Dependabot config without the npm entry of one folder. The same text when it has none, null when GEL cannot take it out. */
export function dropEntry(text, dir) {
  const doc = parsed(text);
  if (!Array.isArray(doc?.updates)) return null;
  const mine = (u) => u?.["package-ecosystem"] === "npm" && String(u.directory ?? "").split("/").filter(Boolean).join("/") === dir;
  const at = doc.updates.findIndex(mine);
  if (at < 0) return JSON.stringify(doc).includes(dir) ? null : text;
  if (doc.updates.length === 1) return null;
  const lines = text.split("\n");
  const starts = lines.flatMap((l, i) => (/^\s*- package-ecosystem\s*:/.test(l) ? [i] : []));
  if (starts.length !== doc.updates.length) return null;
  const ind = lines[starts[at]].match(/^ */)[0].length;
  let end = starts[at] + 1;
  while (end < lines.length && /\S/.test(lines[end]) && lines[end].match(/^ */)[0].length > ind) end++;
  lines.splice(starts[at], end - starts[at]);
  const out = lines.join("\n"), want = { ...doc, updates: doc.updates.filter((_, i) => i !== at) };
  return isDeepStrictEqual(parsed(out), want) ? out : null;
}

/** Pure: why the pin's folder has to stay, or null. Switched-off workflows, a .gitignore and comments are no readers. */
export function whyKeep(dir, files, read, edited) {
  const inside = files.filter((f) => f.startsWith(`${dir}/`));
  if (!dir.startsWith(".github/") || inside.some((f) => !PIN_FILES.has(f.slice(dir.length + 1)))) return `${dir} holds more than the pin`;
  let pkg;
  try { pkg = JSON.parse(read(`${dir}/package.json`)); } catch { return `${dir}/package.json could not be read`; }
  const deps = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies, ...pkg.optionalDependencies, ...pkg.peerDependencies });
  if (deps.length !== 1 || deps[0] !== "npm" || pkg.scripts) return `${dir}/package.json holds more than the npm pin`;
  const reader = files.find((f) => !inside.includes(f) && !f.startsWith(".github/workflows-disabled/") && !/(^|\/)\.gitignore$/.test(f) && String(edited.get(f) ?? read(f) ?? "").split("\n").some((l) => l.includes(dir) && !/^\s*#/.test(l)));
  return reader ? `${reader} still reads ${dir}` : null;
}

export function fixRedundantNpm(root, findings, files) {
  const read = (f) => { const p = join(root, f); return existsSync(p) ? readFileSync(p, "utf8") : null; };
  const edited = new Map(), dirs = new Map(), unresolved = [];
  let fixed = 0;
  for (const file of new Set(findings.map((f) => f.file))) {
    const text = read(file), hits = hitsFor(file, text ?? ""), out = dropSteps(text ?? "", hits);
    if (out === null) { unresolved.push({ file, line: hits[0]?.line ?? 0, why: "taking the step out would change more than the step" }); continue; }
    edited.set(file, out);
    fixed += hits.length;
    for (const h of hits) if (h.dir) dirs.set(h.dir, { file, line: h.line });
  }
  const gone = [];
  for (const [dir, at] of dirs) {
    const cfg = files.find((f) => /^\.github\/dependabot\.ya?ml$/.test(f));
    const next = cfg ? dropEntry(edited.get(cfg) ?? read(cfg), dir) : null;
    const after = new Map(edited);
    if (next !== null) after.set(cfg, next);
    const why = cfg && next === null ? `${cfg} names ${dir} in a way GEL does not rewrite` : whyKeep(dir, files, read, after);
    if (why) { unresolved.push({ ...at, why: `the pin stays: ${why}` }); continue; }
    if (cfg && next !== read(cfg)) edited.set(cfg, next);
    gone.push(...files.filter((f) => f.startsWith(`${dir}/`)));
  }
  for (const [f, t] of edited) writeFileSync(join(root, f), t);
  for (const f of gone) rmSync(join(root, f));
  return { files: [...edited.keys(), ...gone], fixed, unresolved };
}
