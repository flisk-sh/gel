// The autofix's second fixer: rewrite what the sonar-patterns guard reports, mechanically.
//   `[ a = b ]`  ->  `[[ a = b ]]`            (bash:S7688, only when the two forms mean the same)
//   `.sort()`    ->  `.sort((a, b) => ...)`    (typescript:S2871, the default order kept, also for numbers; only on what is
//                                surely an Array, as a typed array's own default order is by number)
//   `.replace(/--.*$/gm, "")` -> cut each line at `indexOf("--")`  (S5852, from sonar-patterns in .ts and
//                                js-regex-backtracking in .js/.mjs/.cjs; only a plain literal and an empty replacement)
//   `execFileSync("bunx", [...])` -> `execFileSync(process.execPath, ["x", ...])`  (S4036, from os-command-path; also
//                                `bun` and `node`). Only when every way the repo starts the file uses that runtime
//                                (runtimeOf); a node shebang on a file only bun runs becomes a bun shebang.
// It edits only the lines the guard names, skips what it cannot prove safe, and the guards decide whether the result is better.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { walk } from "./fs.mjs";
import { hitsFor as pathHits } from "../guards/os-command-path/index.mjs";
import { hitsFor as sonarHits } from "../guards/sonar-patterns/index.mjs";
import { hitsFor as jsRegexHits } from "../guards/js-regex-backtracking/index.mjs";

// Each hit carries the guard that found it, so `gel fix` lowers that guard's own baseline.
const tag = (guard, hits) => hits.map((h) => ({ ...h, guard }));
const hitsFor = (file, text) => [...tag("sonar-patterns", sonarHits(file, text)), ...tag("js-regex-backtracking", jsRegexHits(file, text)), ...tag("os-command-path", pathHits(file, text))];

const COMPARE = "(a, b) => (a < b ? -1 : a > b ? 1 : 0)";
// the order `.sort()` has for every type, written out: a fixer keeps behaviour, also where that behaviour looks wrong
const COMPARE_AS_TEXT = "(a, b) => (String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0)";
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

// What these return is always strings. Anything else may hold numbers, and `.sort()` orders those as text: 10 before 9.
const STRINGS = /(?:Object\.(?:keys|getOwnPropertyNames)|readdirSync)\([^()]*\)$/;

// Where the bracket that closes at the end of `code` opens, or -1.
function openOf(code) {
  let depth = 0;
  for (let i = code.length - 1; i >= 0; i--) {
    if (")]}".includes(code[i])) depth++;
    else if ("([{".includes(code[i]) && --depth === 0) return i;
  }
  return -1;
}
const ARRAY_CALL = /(?:^|[^\w$.])(?:Object\.(?:keys|values|entries|getOwnPropertyNames)|Array\.(?:from|of)|(?:fs\.)?readdirSync)$/;
// no typed array has these, and what they return is an Array
const ARRAY_ONLY = /\.(?:split|flat|flatMap|concat)$/;
// these return the kind they were called on, so a typed array stays one
const SAME_KIND = /\??\.(?:map|filter|slice|reverse|toReversed|sort|toSorted)$/;

/** True when the expression `code` ends with is an Array for sure, by this line alone: `xs` may be a Uint8Array. */
function surelyArray(code) {
  const at = openOf(code);
  if (at < 0) return false;
  const before = code.slice(0, at).trimEnd();
  // a literal, not `xs[0]`: nothing that can be indexed stands before it
  if (code.endsWith("]")) return !/[\w$)\]}"'`.]$/.test(before) || /(?:^|[^\w$.])(?:return|await|yield|of|in|case|default)$/.test(before);
  if (!code.endsWith(")")) return false;
  if (ARRAY_CALL.test(before) || ARRAY_ONLY.test(before)) return true;
  const same = SAME_KIND.exec(before);
  return same !== null && surelyArray(before.slice(0, same.index));
}

// null where the value may be a typed array: that one sorts by number, [2, 10], and the text order would make it [10, 2].
export function sortLine(line) {
  const m = /\.(sort|toSorted)\(\s*\)/.exec(line);
  if (!m) return null;
  const on = line.slice(0, m.index);
  // brackets inside strings and simple regexes are not code
  const code = on.replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`/g, '""').replace(/\(\/(?:[^/\\]|\\.)+\/[a-z]*(?=[,)])/g, "(0");
  if (!surelyArray(code)) return null;
  return `${on}.${m[1]}(${STRINGS.test(on) ? COMPARE : COMPARE_AS_TEXT})${line.slice(m.index + m[0].length)}`;
}

// `.replace(/LIT.*$/gm, "")` with a plain literal: drop each line from the first LIT on, as the regex does. A `\r` before
// the line break stays, as `$` stops there in multiline mode. Anything else (metacharacters, a replacement) returns null.
const CUT = /\.replace\(\/([^\\^$.*+?()[\]{}|/\s]+)\.\*\$\/([a-z]*)\s*,\s*(""|''|``)\s*\)/;
export function cutLine(line) {
  const m = CUT.exec(line);
  if (!m || !m[2].includes("g") || !m[2].includes("m") || /[iuvsy]/.test(m[2])) return null;
  // written into source code: < and > escaped too, so the literal cannot close a <script> it lands in
  const lit = JSON.stringify(m[1]).replace(/[<>\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`);
  const cut = `.split("\\n").map((l) => (l.includes(${lit}) ? l.slice(0, l.indexOf(${lit})) + (l.endsWith("\\r") ? "\\r" : "") : l)).join("\\n")`;
  return line.slice(0, m.index) + cut + line.slice(m.index + m[0].length);
}

// The runtime that runs `file`: "bun", "node" or null when the repo does not say, or says two things. It reads how
// package.json scripts, workflows and shell scripts start it (`bun scripts/x.mjs`, `node ./scripts/x.mjs`), and the
// shebang when nothing starts it. A file another source file imports runs under the importer, so that is null; one
// that only tests import counts only when the test command is `bun test` (for bun).
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
export function runtimeOf(root, file) {
  const read = (f) => { try { return readFileSync(join(root, f), "utf8"); } catch { return null; } };
  const text = read(file);
  if (text == null) return null;
  const bang = /^#!.*\b(bun|node)\b/.exec(text.split("\n")[0])?.[1] ?? null;
  const files = walk(root);
  const starts = new RegExp(`(?:^|[\\s;&|("'\`])(bunx?|node|npx|tsx|deno|ts-node)(?:\\s+run)?(?:\\s+-[\\w-]+(?:[= ][^\\s-]\\S*)?)*\\s+(?:\\.\\/)?${esc(file)}(?=$|[\\s;&|)"'\`])`, "gm");
  const seen = new Set();
  for (const f of files.filter((f) => /(^|\/)package\.json$|^\.github\/workflows\/.+\.ya?ml$|\.(sh|bash)$|(^|\/)Makefile$/.test(f))) {
    for (const m of (read(f) ?? "").matchAll(starts)) seen.add(m[1] === "bunx" ? "bun" : m[1]);
  }
  const base = file.slice(file.lastIndexOf("/") + 1).replace(/\.[cm]?[jt]s$/, "");
  const imports = new RegExp(`(?:from\\s*|import\\(\\s*|require\\(\\s*)["'][^"']*\\/${esc(base)}(?:\\.[cm]?[jt]s)?["']`);
  const importers = files.filter((f) => f !== file && /\.[cm]?[jt]sx?$/.test(f) && imports.test(read(f) ?? ""));
  if (importers.some((f) => !/(?:(^|\/)(tests?|__tests__)\/)|(?:\.(test|spec)\.[cm]?[jt]sx?$)/.test(f))) return null;
  if (importers.length) seen.add(/\bbun\s+test\b/.test(JSON.parse(read("package.json") ?? "{}")?.scripts?.test ?? "") ? "bun" : "other");
  if (seen.size > 1 || [...seen].some((r) => r !== "bun" && r !== "node")) return null;
  return seen.size ? [...seen][0] : bang;
}

// `execFileSync("bunx", [a, ...])` -> `execFileSync(process.execPath, ["x", a, ...])` under bun; `"bun"` under bun and
// `"node"` under node just become process.execPath. execFile/execFileSync/spawn/spawnSync only (exec takes a shell line),
// and only when the arguments are an array literal or a plain name.
export function execPathLine(line, runtime) {
  const m = /\b(execFileSync|execFile|spawnSync|spawn)\s*\(\s*(["'`])(bunx|bun|node)\2\s*,\s*(\[|[A-Za-z_$][\w$]*\s*[,)])/.exec(line);
  if (!m) return null;
  const cmd = m[3];
  if ((cmd === "node") !== (runtime === "node") || !runtime) return null;
  const head = line.slice(0, m.index) + `${m[1]}(process.execPath, `;
  const rest = line.slice(m.index + m[0].length - m[4].length);
  if (cmd !== "bunx") return head + rest;
  if (m[4] === "[") return `${head}[${/^\[\s*\]/.test(rest) ? '"x"' : '"x", '}${rest.slice(1)}`;
  const name = /^[A-Za-z_$][\w$]*/.exec(rest)[0];
  return `${head}["x", ...${name}]${rest.slice(name.length)}`;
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
    let runtime;
    for (const f of list) {
      const line = text[f.line - 1];
      if (f.message.includes("S4036") && runtime === undefined && !f.message.includes("shebang")) runtime = runtimeOf(root, file);
      // the bun-only form under a node shebang: only the shebang changes, and only when bun is what starts the file
      if (f.message.includes("the shebang runs node")) {
        if (runtime === undefined) runtime = runtimeOf(root, file);
        if (runtime === "bun" && /^#!.*\bnode\b/.test(text[0])) { text[0] = "#!/usr/bin/env bun"; changed = true; fixed++; }
        else unresolved.push({ file, line: f.line, why: f.message });
        continue;
      }
      const next = f.message.includes("S7688") ? bracketLine(line) : f.message.includes("S2871") ? sortLine(line) : f.message.includes("S5852") ? cutLine(line) : f.message.includes("S4036") ? execPathLine(line, runtime) : null;
      // a node shebang on a file only bun starts would run the rewritten call under node: it says bun now
      if (next != null && next !== line && f.message.includes("S4036") && runtime === "bun" && /^#!.*\bnode\b/.test(text[0])) text[0] = "#!/usr/bin/env bun";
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
