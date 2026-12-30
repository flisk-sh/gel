// No node imports here: this file also runs in a browser. `read(file)` returns the file text or null.
//
// From a review of flisk-sh/code#750: `dir.split("/").pop()` on a folder made by `mkdtempSync(join(tmpdir(), ...))`. Windows writes
// that path with `\`, so the "last part" is the whole path, and everywhere else it works. Only a value the file itself shows to be
// an operating system path is reported: what node:path, node:os, node:fs or node:url gave, `process.cwd()`, `__dirname` and
// `import.meta.dir`. A URL, a repository name "owner/repo" and `path.posix` use "/" on every system.
// Not seen: a path that arrives as a parameter, or passes through another variable first.
import { boundNames, closing, codeOnly, importsOf, isWrittenCode, lineAt } from "../../lib/js-code.mjs";

export const name = "path-split";

const FROM = {
  path: ["join", "resolve", "dirname", "normalize"],
  os: ["tmpdir", "homedir"],
  fs: ["mkdtempSync", "realpathSync"],
  url: ["fileURLToPath"],
};
const escaped = (s) => s.replace(/\\/g, "\\\\").replace(/\$/g, "\\$");

/** Pure: the ways this file can call a function that returns an operating system path, as one pattern source. */
function makers(text, code) {
  const out = ["process\\s*\\.\\s*cwd"];
  for (const m of importsOf(text, code)) {
    const module = m.from.replace(/^node:/, ""), fns = FROM[module];
    if (!fns) continue;
    for (const b of boundNames(m.clause)) {
      if (fns.includes(b.name)) out.push(escaped(b.as));
      else if (b.name === "default" || b.name === "*") out.push(`${escaped(b.as)}\\s*\\.\\s*(?:${fns.join("|")})`);
    }
  }
  return out.join("|");
}

/** Pure: is `id` given one value only, and never a parameter? Two meanings for one name are left alone. */
function oneMeaning(code, id) {
  const n = escaped(id);
  const writes = code.match(new RegExp(`(?<![\\w$.])${n}\\s*(?::[^=;\\n]*)?=(?![=>])`, "g")) ?? [];
  const parameter = new RegExp(`\\([^()]*(?<![\\w$.])${n}(?![\\w$])[^()]*\\)\\s*(?::[^={};]*)?(?:=>|\\{)|(?<![\\w$.])${n}\\s*=>`);
  const loop = new RegExp(`\\bfor\\s*\\(\\s*(?:const|let|var)\\s+${n}(?![\\w$])`);
  const headers = code.replace(/\b(?:if|while|switch|for)\s*\(/g, "; ");
  return writes.length === 1 && !parameter.test(headers) && !loop.test(code);
}

/** Pure: each `.split("/")` on an operating system path, as [{ at, end, line }]; `at` to `end` is the argument with its quotes. */
export function splits(text) {
  if (!/\.\s*split\s*\(\s*(["'`])\/\1/.test(text)) return [];
  const code = codeOnly(text), call = makers(text, code), out = [];
  const starts = new RegExp(`^\\s*(?:await\\s+)?(?:${call})\\s*\\(`);
  const paths = new Set(["__dirname", "__filename"]);
  for (const m of code.matchAll(/(?<![\w$.])(?:const|let|var)\s+([\w$]+)\s*(?::[^=;\n]*)?=(?![=>])/g)) {
    const from = m.index + m[0].length, hit = starts.exec(code.slice(from));
    if (!hit) continue;
    const close = closing(code, from + hit[0].length - 1);
    // the whole value is the call: `join(a, b).replaceAll(sep, "/")` is no longer the system's path
    if (close >= 0 && /^[ \t]*!?[ \t]*(?:;|,|\)|$|\r?\n(?!\s*[.[]))/.test(code.slice(close + 1)) && oneMeaning(code, m[1])) paths.add(m[1]);
  }
  for (const m of code.matchAll(/\.\s*split\s*\(\s*(?=["'`])/g)) {
    const at = m.index + m[0].length, quote = text[at];
    if (text.slice(at, at + 3) !== `${quote}/${quote}` || !/^\s*[),]/.test(code.slice(at + 3))) continue;
    const before = code.slice(0, m.index).trimEnd();
    const id = /(?<![\w$.])([\w$]+)!?$/.exec(before)?.[1];
    let path = (id && paths.has(id)) || /(?<![\w$.])import\s*\.\s*meta\s*\.\s*(?:dir|dirname|path|filename)!?$/.test(before);
    if (!path && before.endsWith(")")) {
      // the split sits right on the call: find the bracket that opens it
      let depth = 0, open = before.length - 1;
      for (; open >= 0; open--) {
        if (")]}".includes(before[open])) depth++;
        else if ("([{".includes(before[open]) && --depth === 0) break;
      }
      path = open > 0 && new RegExp(`(?<![\\w$.])(?:${call})\\s*$`).test(before.slice(0, open));
    }
    if (path) out.push({ at, end: at + 3, line: lineAt(text, m.index) });
  }
  return out;
}

export function hitsFor(file, text) {
  if (!isWrittenCode(file)) return [];
  const lines = text.split("\n");
  return splits(text).filter((h) => !/NOSONAR/.test(lines[h.line - 1])).map((h) => ({ file, line: h.line, message: "a file path split on \"/\" stays whole on Windows: split on /[\\\\/]/, or use basename() from node:path" }));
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
