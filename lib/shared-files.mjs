// The sources a repo's copy is made from: templates/shared/<name>. The guard (guards/shared-files) judges a copy; this file writes one.
import { readFileSync, writeFileSync, readdirSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { hash, MARKER } from "../house/flisk/shared-files/index.mjs";

const here = dirname(fileURLToPath(import.meta.url));
export const SOURCES = join(here, "..", "templates", "shared");

/** Every source name (`mcp-count/counter.js`) and its text. */
export function sources(dir = SOURCES, prefix = "") {
  const out = {};
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    if (statSync(p).isDirectory()) Object.assign(out, sources(p, `${prefix}${e}/`));
    else out[`${prefix}${e}`] = readFileSync(p, "utf8");
  }
  return out;
}

/** A repo's copy: the marker line, then the source unchanged. */
export const copyOf = (name, text) => `// gel:shared ${name} ${hash(text)}\n${text}`;

/** The text of manifest.mjs for the sources now in templates/shared. */
export function manifest(all = sources()) {
  const rows = Object.keys(all).sort((a, b) => a.localeCompare(b, "en")).map((n) => `  ${JSON.stringify(n)}: ${JSON.stringify(hash(all[n]))},`);
  return `// Written by \`node scripts/sync-shared-files.mjs --write\`; tests/shared-files.test.mjs fails when it is out of date.\nexport const SHARED = {\n${rows.join("\n")}\n};\n`;
}

/** Rewrite the copies the guard named. Returns { files, fixed, unresolved }. */
export function fixSharedFiles(root, findings, all = sources()) {
  const files = [], unresolved = [];
  for (const file of [...new Set(findings.map((f) => f.file))]) {
    const path = join(root, file);
    const m = MARKER.exec(readFileSync(path, "utf8"));
    if (!m || !all[m[1]]) { unresolved.push({ file, line: 1, why: "no shared source with that name" }); continue; }
    const next = copyOf(m[1], all[m[1]]);
    if (next === readFileSync(path, "utf8")) continue;
    writeFileSync(path, next);
    files.push(file);
  }
  return { files, fixed: files.length, unresolved };
}

// --- the pin producer (lib/batch/pin.mjs): a pin bump carries the copies too, so the guard never finds one stale ---

const baseName = (p) => p.slice(p.lastIndexOf("/") + 1);
const SKIP_DIRS = /(^|\/)(node_modules|dist|build|\.wrangler|\.gel-engine)\//;

/** The paths in a repo's tree that may hold a copy: a copy keeps the file name of its source (`counter.js`). */
export function copyPaths(paths, all) {
  const names = new Set(Object.keys(all).map(baseName));
  return paths.filter((p) => names.has(baseName(p)) && !SKIP_DIRS.test(p));
}

/** The new text of a copy, or null when it is not a copy (no marker), names no source, or is already current. */
export function refreshedCopy(text, all) {
  const m = MARKER.exec(text);
  if (!m || !all[m[1]]) return null;
  const next = copyOf(m[1], all[m[1]]);
  return next === text ? null : next;
}
