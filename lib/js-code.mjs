// What in a JavaScript or TypeScript file is code. No node imports: guards use it, and guards also run in a browser (ADR 0004).

// what stands before a slash that starts a regular expression; after a value it divides
const BEFORE_REGEX = /[([{,;=:?!&|+\-*%~^<>}]$|\b(?:return|typeof|case|in|of|do|else|void|delete|throw|new|await|yield)$/;
const startsRegex = (before) => {
  const last = before.trimEnd();
  return !last || before.slice(last.length).includes("\n") || BEFORE_REGEX.test(last);
};

/**
 * Pure: `text` with every comment and the inside of every string, template and regular expression replaced by spaces, so each
 * character keeps its place. Quotes stay. Code inside `${}` is code. A guard that matches on the result does not take a test's
 * fixture for the real thing, and a fixer can edit the original at the same index.
 */
export function codeOnly(text) {
  const out = text.split("");
  const blank = (from, to) => { for (let k = from; k < to && k < out.length; k++) if (out[k] !== "\n") out[k] = " "; };
  const open = []; // for each `${` we are inside: how many `{` are open in it
  let i = 0;
  // from just after a backtick or a closing `}` to the end of that part of the template
  const template = () => {
    const from = i;
    while (i < text.length && text[i] !== "`" && !text.startsWith("${", i)) i += text[i] === "\\" ? 2 : 1;
    blank(from, i);
    if (text[i] === "`") i++;
    else if (i < text.length) { i += 2; open.push(0); }
  };
  while (i < text.length) {
    const c = text[i];
    if (text.startsWith("//", i) || (i === 0 && text.startsWith("#!"))) {
      const end = text.indexOf("\n", i);
      const to = end < 0 ? text.length : end;
      blank(i, to);
      i = to;
    } else if (text.startsWith("/*", i)) {
      const end = text.indexOf("*/", i + 2);
      const to = end < 0 ? text.length : end + 2;
      blank(i, to);
      i = to;
    } else if (c === '"' || c === "'") {
      const from = ++i;
      while (i < text.length && text[i] !== c && text[i] !== "\n") i += text[i] === "\\" ? 2 : 1;
      blank(from, i);
      i++;
    } else if (c === "`") { i++; template(); }
    else if (c === "/" && startsRegex(out.slice(Math.max(0, i - 40), i).join(""))) {
      const from = i + 1;
      let k = from, set = false;
      while (k < text.length && text[k] !== "\n" && (set || text[k] !== "/")) {
        if (text[k] === "[") set = true;
        else if (text[k] === "]") set = false;
        k += text[k] === "\\" ? 2 : 1;
      }
      if (text[k] === "/") { blank(from, k); i = k + 1; } else i++; // no closing slash on the line: a division
    } else {
      if (open.length && c === "{") open[open.length - 1]++;
      if (open.length && c === "}" && open[open.length - 1]-- === 0) { open.pop(); i++; template(); continue; }
      i++;
    }
  }
  return out.join("");
}

/** Pure: the index of the bracket that closes the one at `at`, in text codeOnly returned; -1 when it never closes. */
export function closing(code, at) {
  let depth = 0;
  for (let i = at; i < code.length; i++) {
    if ("([{".includes(code[i])) depth++;
    else if (")]}".includes(code[i]) && --depth === 0) return i;
  }
  return -1;
}

/** Pure: the 1-based line of an index. */
export const lineAt = (text, at) => text.slice(0, at).split("\n").length;

const CODE = /\.[cm]?[jt]sx?$/;
const NOT_OURS = /(?:(?:^|\/)(?:node_modules|vendor|dist|build|\.git)\/)|(?:\.(?:d\.[cm]?ts|min\.[cm]?js)$)/;
/** A JavaScript or TypeScript file somebody writes by hand, tests included. */
export const isWrittenCode = (f) => CODE.test(f) && !NOT_OURS.test(f);

/** Pure: the file's static imports that bind a value, as [{ at, end, clause, from, quote, semi }], in order. */
export function importsOf(text, code = codeOnly(text)) {
  const out = [];
  for (const m of code.matchAll(/^import(?=[\s{*])/gm)) {
    const at = m.index, open = at + code.slice(at).search(/["';(]/), quote = code[open];
    if (open < at || (quote !== '"' && quote !== "'")) continue;
    const words = code.slice(at + 6, open).trim(), close = code.indexOf(quote, open + 1);
    if (!/[\s}]from$/.test(words) || /^type\s+[^,\s]/.test(words.slice(0, -4)) || close < 0) continue;
    let end = close + 1;
    // `with { type: "json" }` belongs to the statement
    const brace = code.indexOf("{", end);
    if (brace > 0 && /^(?:with|assert)$/.test(code.slice(end, brace).trim())) end = closing(code, brace) + 1 || end;
    const semi = code.slice(end).search(/[^ \t]/);
    if (code[end + semi] === ";") end += semi + 1;
    out.push({ at, end, clause: words.slice(0, -4).trim(), from: text.slice(open + 1, close), quote, semi: code[end - 1] === ";" });
  }
  return out;
}

/** Pure: an import clause as { inside, outside } its braces; inside is null when there are none. */
const parts = (clause) => {
  const open = clause.indexOf("{"), close = clause.indexOf("}", open);
  return open < 0 || close < 0 ? { inside: null, outside: clause } : { inside: clause.slice(open + 1, close), outside: clause.slice(0, open) + clause.slice(close + 1) };
};

/** Pure: the names an import clause binds, as [{ name, as }]; a default import has the name "default". */
export function boundNames(clause) {
  const names = [];
  const { inside, outside } = parts(clause);
  for (const part of (inside ?? "").split(",")) {
    const m = /^([\w$]+)(?:\s+as\s+([\w$]+))?$/.exec(part.trim());
    if (m) names.push({ name: m[1], as: m[2] ?? m[1] });
  }
  for (const part of outside.split(",")) {
    const star = /^\*\s+as\s+([\w$]+)$/.exec(part.trim()), def = /^([\w$]+)$/.exec(part.trim());
    if (star) names.push({ name: "*", as: star[1] });
    else if (def) names.push({ name: "default", as: def[1] });
  }
  return names;
}

/**
 * Pure: `text` with `name` imported from the first of `modules` it already imports names from, else from `modules[0]` in a new line
 * after the last import. null when the file has no import to stand next to, or already uses the name for something else. A fixer
 * that has written the name into `text` passes the file as it was in `before`.
 */
export function withImport(text, name, modules, before = text) {
  const code = codeOnly(text), imports = importsOf(text, code);
  if (imports.some((m) => modules.includes(m.from) && boundNames(m.clause).some((b) => b.name === name && b.as === name))) return text;
  if (!imports.length || new RegExp(`(?<![\\w$.])${name}(?![\\w$])`).test(codeOnly(before))) return null;
  const beside = imports.find((m) => modules.includes(m.from) && /\w/.test(parts(m.clause).inside ?? ""));
  if (beside) {
    const close = code.indexOf("}", beside.at), last = code.slice(0, close).trimEnd().length;
    const comma = text[last - 1] === ",", names = text.slice(0, comma ? last - 1 : last);
    // one name on a line of its own: so is the new one
    const alone = /\n([ \t]*)[\w$]+(?:\s+as\s+[\w$]+)?$/.exec(names);
    const gap = alone ? `\n${alone[1]}` : " ";
    return `${names},${gap}${name}${comma ? "," : ""}${text.slice(last)}`;
  }
  const last = imports.at(-1), eol = /\r\n/.test(text) ? "\r\n" : "\n";
  return `${text.slice(0, last.end)}${eol}import { ${name} } from ${last.quote}${modules[0]}${last.quote}${last.semi ? ";" : ""}${text.slice(last.end)}`;
}

/** Pure: one line of JavaScript without its comments. A `//` inside a string ("https://x") is not a comment. */
export function withoutComments(line) {
  let quote = null, out = "";
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quote) {
      out += c;
      if (c === "\\") out += line[++i] ?? "";
      else if (c === quote) quote = null;
    } else if (line.startsWith("//", i)) break;
    else if (line.startsWith("/*", i)) {
      const end = line.indexOf("*/", i + 2);
      if (end < 0) break;
      i = end + 1;
    } else {
      if (c === '"' || c === "'" || c === "`") quote = c;
      out += c;
    }
  }
  return out;
}
