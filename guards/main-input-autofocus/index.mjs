// No node imports here: this file also runs in a browser. `read(file)` returns file text or null.
// main-input-autofocus (docs/adr/0130): a page is there for one box (paste a link, search, ask), and it opens without the cursor in it, so every
// visitor has to click before typing. The main box is the first field after the `<h1>`, close under it: no `<h2>`, section, table, list or footer
// between them and little text, because focus on a box further down makes the page jump.
// Read in HTML files and in the strings that a program builds pages from. Nothing is said when anything of the page has autofocus already or the script
// calls .focus(); when the box holds a value, or asks for an email or a password (a phone would cover the page with its keyboard for a form that is
// mostly not why somebody came); when it has no name of any kind, as in an example; and for a box with
// `data-autofocus="off"`. React components are not read here: the Site watch looks at the live front page (waitsForClick in lib/best-sites.mjs).
// `gel fix main-input-autofocus` adds the word (lib/fix-main-input-autofocus.mjs).
import { isTestPath } from "../../lib/fs.mjs";

export const name = "main-input-autofocus";

const PAGE = /\.(?:html?|[cm]?[jt]s)$/;
const SKIP = /(?:^|\/)(?:node_modules|dist|build|vendor|e2e|evals|bench|examples?|guards|_site)\/|(?:^|\/)[\w.-]*-test\.[a-z]+$|\.(?:generated|min|d)\.[a-z]+$/;
export const isPage = (f) => PAGE.test(f) && !SKIP.test(f) && !isTestPath(f);

const FAR = 600; // letters of text between the title and the box: more, and the box is mostly not on a phone's first screen
const STOP = /<(?:h[12]|section|article|table|ul|ol|pre|footer|dialog|template|fieldset|\/main|\/body|\/html)\b/i;
const FIELD = /<(input|textarea|select)\b/gi;
const TYPED = new Set(["text", "search", "url"]);

/** The index after the `>` that ends the tag at `at`, or -1. A `>` in quotes or in `${ ... }` does not end it. */
export function tagEnd(text, at) {
  let quote = "", depth = 0;
  for (let i = at; i < text.length && i < at + 3000; i++) {
    const c = text[i];
    if (c === "$" && text[i + 1] === "{") { depth++; i++; }
    else if (depth) { if (c === "{") depth++; else if (c === "}") depth--; }
    else if (quote) { if (c === quote) quote = ""; }
    else if (c === '"' || c === "'") quote = text[i - 1] === "=" ? c : quote;
    else if (c === ">") return i + 1;
    else if (c === "<" && i > at || c === "`") return -1;
  }
  return -1;
}

const attr = (tag, key) => new RegExp(`\\s${key}(?:\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+)))?(?=[\\s>/]|$)`, "i").exec(tag);
const valueOf = (m) => m && (m[1] ?? m[2] ?? m[3] ?? "");
const lineOf = (text, at) => text.slice(0, at).split("\n").length;

/** Pure: may this open tag take the cursor? */
function takes(tag, kind) {
  if (kind === "select") return false;
  if (kind === "input" && !TYPED.has((valueOf(attr(tag, "type")) ?? "text").toLowerCase())) return false;
  if (!["id", "name", "aria-label"].some((a) => attr(tag, a))) return false;
  if (["disabled", "readonly", "hidden"].some((a) => attr(tag, a)) || valueOf(attr(tag, "value")) || valueOf(attr(tag, "data-autofocus")) === "off") return false;
  return !/\b(?:e-?mail|password)\b/i.test(`${valueOf(attr(tag, "name"))} ${valueOf(attr(tag, "autocomplete"))}`);
}

/** Pure: the main boxes of a file's pages without the cursor: [{ at, end, line, tag }]. */
export function mainInputs(file, text) {
  if (!/<h1\b/i.test(text) || /\.focus\(/.test(text)) return [];
  const html = /\.html?$/i.test(file);
  if (html && /\sautofocus\b/i.test(text)) return [];
  const heads = [...text.matchAll(/<h1\b/gi)].map((m) => m.index), out = [];
  if (html && heads.length > 1) return [];
  heads.forEach((from, n) => {
    const close = text.indexOf("</h1>", from);
    if (close < 0) return;
    const page = text.slice(close + 5, heads[n + 1] ?? text.length);
    const near = page.slice(0, STOP.exec(page)?.index ?? page.length);
    // a hidden input on the way is no box
    const first = [...near.matchAll(FIELD)].find((m) => (valueOf(attr(near.slice(m.index, tagEnd(near, m.index)), "type")) ?? "").toLowerCase() !== "hidden");
    if (!first || /\sautofocus\b/i.test(page)) return;
    const end = tagEnd(near, first.index);
    if (end < 0) return;
    const tag = near.slice(first.index, end);
    if (!takes(tag, first[1].toLowerCase())) return;
    const before = near.slice(0, first.index);
    // a part that is hidden until a script shows it, and a box that is there only sometimes: `${many ? '<input ...>' : ''}`
    if (/<[a-z][^<>]*\shidden(?=[\s>=])[^<>]*>/i.test(before.replace(/<input\b[^<>]*>/gi, "")) || /[?&]\s*["'`]$/.test(before)) return;
    if (first[1].toLowerCase() === "textarea" && near.slice(end).trimStart()[0] !== "<") return; // it opens with a text in it
    if (before.split("<").map((part, i) => (!i ? part : /^[\s\d=-]/.test(part) ? "<" + part : " " + part.slice(part.indexOf(">") + 1))).join("").replace(/\s+/g, " ").length > FAR) return;
    const at = close + 5 + first.index;
    out.push({ at, end: at + tag.length, line: lineOf(text, at), tag });
  });
  return out;
}

export function run({ files, read, cfg }) {
  if (cfg?.status === "archived") return { pass: true, findings: [] };
  const findings = [];
  for (const file of files.filter(isPage)) {
    for (const b of mainInputs(file, read(file) ?? "")) findings.push({ file, line: b.line, message: "the page opens without the cursor in its main box, so every visitor has to click before typing: add autofocus to it, or data-autofocus=\"off\" if the page is not there for that box" });
  }
  return { pass: findings.length === 0, findings };
}
