// The autofix's second fixer: rewrite what the sonar-patterns guard reports, mechanically.
//   `[ a = b ]`  ->  `[[ a = b ]]`            (bash:S7688, only when the two forms mean the same)
//   `.sort()`    ->  `.sort((a, b) => ...)`    (typescript:S2871, default order kept for strings)
//   `.replace(/--.*$/gm, "")` -> cut each line at `indexOf("--")`  (S5852, from sonar-patterns in .ts and
//                                js-regex-backtracking in .js/.mjs/.cjs; only a plain literal and an empty replacement)
// It edits only the lines the guard names, skips what it cannot prove safe, and the guards decide whether the result is better.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { hitsFor as sonarHits } from "../guards/sonar-patterns/index.mjs";
import { hitsFor as jsRegexHits } from "../guards/js-regex-backtracking/index.mjs";

const hitsFor = (file, text) => [...sonarHits(file, text), ...jsRegexHits(file, text)];

const COMPARE = "(a, b) => (a < b ? -1 : a > b ? 1 : 0)";
const OPEN = /(^|[\s;&|({!"'])\[ /;

// Wrap the first `[ ... ]` of a bash line in `[[ ... ]]`, or return null when the tests could differ.
export function bracketLine(line) {
  const m = OPEN.exec(line);
  if (!m) return null;
  const start = m.index + m[1].length; // index of "["
  const rest = line.slice(start + 2);
  const close = /\s\](?=$|[\s;&|)}])/.exec(rest);
  if (!close) return null;
  const inner = rest.slice(0, close.index);
  const bare = inner.replace(/"(?:[^"\\]|\\.)*"|'[^']*'/g, '""');
  // `-a` / `-o` / `\( \)` / `<` `>` have another meaning inside [ ]; an unquoted glob or `[` turns a literal into a pattern in [[ ]]
  if (/(^|\s)(-a|-o|\\\(|\\\)|\\<|\\>|<|>|\(|\))(\s|$)/.test(bare) || /[*?[\]]/.test(bare) || /\[|\]/.test(inner.replace(/"(?:[^"\\]|\\.)*"|'[^']*'/g, ""))) return null;
  const tail = rest.slice(close.index + close[0].length);
  if (/(^|[\s;&|({!"'])\[ /.test(tail) || /^\s*\]/.test(tail)) return null; // one test per line, otherwise leave it to a person
  return `${line.slice(0, start)}[[ ${inner} ]]${tail}`;
}

export function sortLine(line) {
  return line.replace(/\.(sort|toSorted)\(\s*\)/, `.$1(${COMPARE})`);
}

// `.replace(/LIT.*$/gm, "")` with a plain literal: drop each line from the first LIT on, as the regex does. A `\r` before
// the line break stays, as `$` stops there in multiline mode. Anything else (metacharacters, a replacement) returns null.
const CUT = /\.replace\(\/([^\\^$.*+?()[\]{}|/\s]+)\.\*\$\/([a-z]*)\s*,\s*(""|''|``)\s*\)/;
export function cutLine(line) {
  const m = CUT.exec(line);
  if (!m || !m[2].includes("g") || !m[2].includes("m") || /[iuvsy]/.test(m[2])) return null;
  const lit = JSON.stringify(m[1]);
  const cut = `.split("\\n").map((l) => (l.includes(${lit}) ? l.slice(0, l.indexOf(${lit})) + (l.endsWith("\\r") ? "\\r" : "") : l)).join("\\n")`;
  return line.slice(0, m.index) + cut + line.slice(m.index + m[0].length);
}

// findings: the guard's findings ignoring the baseline ({ file, line, message }). Returns what changed and what was left.
export function fixSonar(root, findings) {
  const byFile = new Map();
  for (const f of findings) byFile.set(f.file, [...(byFile.get(f.file) ?? []), f]);
  const files = [], unresolved = [];
  let fixed = 0;
  for (const [file, list] of byFile) {
    const path = join(root, file);
    const text = readFileSync(path, "utf8").split("\n");
    let changed = false;
    for (const f of list) {
      const line = text[f.line - 1];
      const next = f.message.includes("S7688") ? bracketLine(line) : f.message.includes("S2871") ? sortLine(line) : f.message.includes("S5852") ? cutLine(line) : null;
      if (next == null || next === line) { unresolved.push({ file, line: f.line, why: f.message }); continue; }
      text[f.line - 1] = next; changed = true; fixed++;
    }
    if (changed) { writeFileSync(path, text.join("\n")); files.push(file); }
  }
  return { files, fixed, unresolved };
}

// All hits of the given files, ignoring the baseline, read from disk.
export function collectHits(root, files) {
  const out = [];
  for (const f of files) {
    let text;
    try { text = readFileSync(join(root, f), "utf8"); } catch { continue; }
    out.push(...hitsFor(f, text));
  }
  return out;
}
