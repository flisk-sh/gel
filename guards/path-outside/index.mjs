// No node imports here: this file also runs in a browser. `read(file)` returns the file text or null.
//
// From a review of flisk-sh/flisk-cli#856: `relative(root, file).startsWith("..")` asks whether a file lies outside a folder, and
// answers yes for `..assets` and `..2024.md` inside it, so a good path is refused. Outside is `..` itself or a path that starts
// with `..` and a separator. Reports only a value that comes from relative() of a path module: another string that starts with
// two dots may mean something else. Code in strings and comments is not code.
import { boundNames, closing, codeOnly, importsOf, isWrittenCode, lineAt } from "../../lib/js-code.mjs";

export const name = "path-outside";

const PATH = /^(?:node:)?path(?:\/(?:posix|win32))?$/;

/** Pure: how this file calls relative(): the names of the function, and of the module, with where each comes from. */
function callers(text, code) {
  const fns = new Map(), mods = new Map();
  for (const m of importsOf(text, code)) {
    if (!PATH.test(m.from)) continue;
    for (const b of boundNames(m.clause)) {
      if (b.name === "relative") fns.set(b.as, m.from);
      else if (["default", "*", "posix", "win32"].includes(b.name)) mods.set(b.as, b.name === "posix" || b.name === "win32" ? `path/${b.name}` : m.from);
    }
  }
  return { fns, mods };
}

/** Pure: does the block that holds index `from` still hold `to`? */
function sameScope(code, from, to) {
  let depth = 0;
  for (let i = from; i < to; i++) {
    if (code[i] === "{") depth++;
    else if (code[i] === "}" && --depth < 0) return false;
  }
  return true;
}

// `.split(path.sep).join("/")` and the like: from here on the separator is a slash
const SLASHES = /^\.split\((?:[\w$]+\.)?sep\)\.join\((["'])\/\1\)$|^\.replaceAll\((["'])\\\\\2,(["'])\/\3\)$|^\.replace\(\/\\\\\/g,(["'])\/\4\)$/;

/** Pure: each `X.startsWith("..")` on a result of relative(), as [{ at, end, line, name, sep }]: sep "/" or "native", or why it is not known. */
export function dotDots(text) {
  if (!/\brelative\b/.test(text) || !/\.startsWith\(\s*["'`]\.\.["'`]\s*\)/.test(text)) return [];
  const code = codeOnly(text), { fns, mods } = callers(text, code), out = [];
  if (!fns.size && !mods.size) return out;
  // every `const x = relative(...)`, with what its value looks like
  const known = [];
  for (const m of code.matchAll(/(?<![\w$.])const\s+([\w$]+)(?::\s*string)?\s*=\s*(?:([\w$]+)\.)?(?:(posix|win32)\.)?([\w$]+)\(/g)) {
    const [, id, mod, flavour, fn] = m;
    const from = mod ? fn === "relative" && mods.get(mod) : fns.get(fn);
    const close = from ? closing(code, m.index + m[0].length - 1) : -1;
    if (close < 0) continue;
    const semi = code.slice(close + 1).search(/;|\n(?!\s*\.)/);
    const rest = text.slice(close + 1, semi < 0 ? text.length : close + 1 + semi).replace(/\s+/g, "");
    const kind = flavour ?? /posix|win32/.exec(from)?.[0];
    const sep = SLASHES.test(rest) || (!rest && kind === "posix") ? "/" : !rest && kind !== "win32" ? "native" : null;
    known.push({ id, at: m.index, end: close, sep, mod: mod ?? null });
  }
  for (const m of code.matchAll(/(?<![\w$.])([\w$]+)\.startsWith\(/g)) {
    const close = closing(code, m.index + m[0].length - 1);
    if (close < 0 || !/^(["'`])\.\.\1$/.test(text.slice(m.index + m[0].length, close).trim())) continue;
    const from = known.filter((k) => k.id === m[1] && k.end < m.index && sameScope(code, k.at, m.index)).at(-1);
    if (from) out.push({ at: m.index, end: close + 1, line: lineAt(text, m.index), name: m[1], sep: from.sep, mod: from.mod, quote: text.slice(m.index + m[0].length).trim()[0] });
  }
  return out;
}

export function hitsFor(file, text) {
  if (!isWrittenCode(file)) return [];
  const lines = text.split("\n");
  return dotDots(text).filter((h) => !/NOSONAR/.test(lines[h.line - 1])).map((h) => ({ file, line: h.line, message: `\`${h.name}.startsWith("..")\` also refuses a name such as \`..assets\` inside the folder: outside is \`..\` itself or \`..\` and a separator` }));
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
