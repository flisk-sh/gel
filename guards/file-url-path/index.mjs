// No node imports here: this file also runs in a browser. `read(file)` returns the file text or null.
//
// From a review of flisk-sh/founder#125: `new URL("..", import.meta.url).pathname` is not a file path. A URL writes a space as
// `%20` and starts a Windows path with `/C:/`, so the file is "not found" in a folder with a space, a non-ASCII letter or on
// Windows, and everywhere else it works. `fileURLToPath()` from node:url gives the path. Only files that import a Node module, or `bun`, or
// call `Bun.`, are read (flisk-sh/traces#119 was a `bun:test` file with neither Node import): in a browser bundle `import.meta.url` is a web address and `.pathname` is right. Code in strings and comments is not code.
// Not seen: a URL kept in a variable first (`const u = new URL(...); u.pathname`).
import { closing, codeOnly, importsOf, isWrittenCode, lineAt } from "../../lib/js-code.mjs";

export const name = "file-url-path";

const NODE = /^node:|^bun(?::|$)|^(?:assert|child_process|crypto|fs|fs\/promises|http|https|module|net|os|path|process|readline|stream|url|util|worker_threads)$/;

/** Pure: each `new URL(..., import.meta.url).pathname` in Node code, as [{ at, end, close, line, chained, self, relative, beside }]. */
export function pathnames(text) {
  if (!/import\.meta\.url/.test(text) || !/\.\s*pathname\b/.test(text)) return [];
  const code = codeOnly(text), out = [];
  if (!importsOf(text, code).some((m) => NODE.test(m.from)) && !/(?<![\w$.])Bun\s*\.\s*[A-Za-z]/.test(code)) return [];
  for (const m of code.matchAll(/(?<![\w$.])new\s+URL\s*\(/g)) {
    const close = closing(code, m.index + m[0].length - 1);
    if (close < 0) continue;
    const from = m.index + m[0].length, args = code.slice(from, close).trimEnd().replace(/,$/, "").trimEnd();
    if (!args.endsWith("import.meta.url")) continue;
    // `new URL(import.meta.url)` is the file itself; else a comma comes before the base
    const before = args.slice(0, -"import.meta.url".length).trimEnd(), self = !before;
    if (!self && !before.endsWith(",")) continue;
    const first = text.slice(from, from + before.length).trimStart();
    if (/^["'`][a-z][\w+.-]+:/i.test(first)) continue;
    const tail = /^\s*\.\s*pathname(?![\w$])/.exec(code.slice(close + 1));
    if (!tail) continue;
    const end = close + 1 + tail[0].length;
    // decoded by hand: the space comes out right
    if (/(?<![\w$.])decodeURI(?:Component)?\s*\(\s*$/.test(code.slice(0, m.index))) continue;
    if (/^\s*=(?!=)/.test(code.slice(end))) continue;
    // a request's address is not a file
    if (/^(?:req|request)\.url\b/.test(first)) continue;
    out.push({ at: m.index, end, close, line: lineAt(text, m.index), chained: /^\s*(?:\?\.|[.[])/.test(code.slice(end)), self, relative: self || (/^["'`][^$"'`]/.test(first) && !first.includes("%")) });
  }
  // the rest of its line works with URLs as well: there the escaped form can be the right one
  for (const h of out) {
    const from = text.lastIndexOf("\n", h.at) + 1, to = (text.indexOf("\n", h.end) + 1 || text.length + 1) - 1;
    const rest = out.reduceRight((t, x) => (x.at >= from && x.end <= to ? t.slice(0, x.at - from) + t.slice(x.end - from) : t), text.slice(from, to));
    h.beside = /\.\s*pathname\b|file:|pathToFileURL/.test(rest);
    h.compared = h.beside && /[!=]==?/.test(rest);
  }
  return out.filter((h) => !h.compared);
}

export function hitsFor(file, text) {
  if (!isWrittenCode(file)) return [];
  const lines = text.split("\n");
  return pathnames(text).filter((h) => !/NOSONAR/.test(lines[h.line - 1])).map((h) => ({ file, line: h.line, message: "`.pathname` of a file URL is not a path (a space becomes %20, Windows gets /C:/): use fileURLToPath() from node:url" }));
}

export function run({ files, read }) {
  const findings = [];
  for (const f of files) {
    if (!isWrittenCode(f)) continue;
    const text = read(f);
    if (text != null) findings.push(...hitsFor(f, text));
  }
  return { pass: findings.length === 0, findings };
}
