// No node imports here: this file also runs in a browser.
// grasp: can a newcomer read a text once and repeat its core back? The core is the first sentence.
// Hard rules fail: a first sentence over 25 words, a banned filler word (whole words: seamless, robust, powerful, leverage ...),
// a description over 240 characters (a UI string over 280), empty text. A 0-100 score is reported (in the pass message) and never fails.
// Texts checked by default: the package.json "description" and the first paragraph of README.md. Add more in docs/gel.json:
//   "grasp": {
//     "docs": ["docs/*.md"],                                   // markdown files (a * glob in the last segment): first paragraph, core rule only
//     "json": [{ "file": "src/strings.json", "path": "en.*", "kind": "ui" }],   // string values; "*" walks every key or index
//     "package_json": true, "readme": true,                    // switch a default source off with false
//     "core_words": 25, "description_chars": 240, "ui_chars": 280, "banned_extra": ["synergize"]
//   }
// json entries: kind "description" (default: core + length rules), "ui" (length rule at ui_chars, no core rule), "doc" (core rule only).
export const name = "grasp";

export const LIMITS = { coreWords: 25, description: 240, ui: 280 };
export const BANNED = [
  "leverage", "leverages", "seamless", "seamlessly", "robust", "cutting-edge", "synergy", "revolutionary",
  "next-generation", "powerful", "utilize", "utilizes", "holistic", "game-changing", "best-in-class",
  "supercharge", "effortless", "effortlessly", "blazing", "world-class", "state-of-the-art", "paradigm",
];

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const bannedRe = (extra = []) => new RegExp(`(?<![\\w-])(${[...BANNED, ...extra.map((w) => esc(String(w).toLowerCase()))].join("|")})(?![\\w-])`, "gi");

export const stripMd = (s) =>
  String(s ?? "")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .split("<").map((part, i) => (!i ? part : /^[\s\d=-]/.test(part) ? "<" + part : part.slice(part.indexOf(">") + 1))).join("")
    .replace(/[*_#>]/g, "")
    .replace(/\s+/g, " ")
    .trim();

/** First sentence: up to the first ". " / "? " / "! " or the end. */
export function core(text) {
  const t = stripMd(text);
  const m = t.match(/^(.+?[.!?])(\s|$)/);
  return (m ? m[1] : t).trim();
}
const words = (s) => (s.match(/\S+/g) || []).length;

/** Hard rules for one text: the list of failures (empty = passes). */
export function check(text, { kind = "description", checkCore = true } = {}, lim = {}) {
  const L = { ...LIMITS, ...lim };
  const t = stripMd(text);
  if (!t) return ["empty: no text to grasp"];
  const fails = [];
  const banned = [...new Set((t.match(bannedRe(L.bannedExtra)) || []).map((w) => w.toLowerCase()))];
  if (banned.length) fails.push(`banned word: ${banned.join(", ")}`);
  const max = kind === "ui" ? L.ui : L.description;
  if (kind !== "doc" && t.length > max) fails.push(`too long: ${t.length} characters, limit ${max}`);
  if (checkCore) {
    const n = words(core(t));
    if (n > L.coreWords) fails.push(`core too long: first sentence is ${n} words, limit ${L.coreWords}`);
  }
  return fails;
}

/** 0-100, reported only: 100 for a short core, less as it grows, minus 15 per banned word. */
export function score(text, lim = {}) {
  const L = { ...LIMITS, ...lim };
  const t = stripMd(text);
  if (!t) return 0;
  const over = Math.max(0, words(core(t)) - 15);
  const bad = (t.match(bannedRe(L.bannedExtra)) || []).length;
  const long = Math.max(0, t.length - L.description) / 10;
  return Math.max(0, Math.round(100 - over * 4 - bad * 15 - long));
}

/** First paragraph after the title of a markdown text. */
export function firstParagraph(md) {
  const body = String(md ?? "").replace(/^---[\s\S]*?---\r?\n/, "");
  for (const block of body.split(/\r?\n\s*\r?\n/)) {
    const b = block.trim();
    if (b && !/^(#|\||```|~~~|!\[|\[!\[|<)/.test(b)) return b;
  }
  return "";
}

// "a.b.*" -> every string below; "*" walks object keys or array indexes.
function pick(node, segs, at, out) {
  if (!segs.length) { if (typeof node === "string") out.push({ at, text: node }); return; }
  if (node == null || typeof node !== "object") return;
  const [s, ...rest] = segs;
  if (s === "*") for (const k of Object.keys(node)) pick(node[k], rest, `${at}.${k}`, out);
  else if (s in node) pick(node[s], rest, `${at}.${s}`, out);
}
const globRe = (g) => new RegExp(`^${g.split("*").map(esc).join("[^/]*")}$`);

/** Every text to judge: [{ where, file, text, kind, checkCore }]. */
export function collect({ cfg, files, read }) {
  const c = cfg?.grasp ?? {};
  const items = [];
  const add = (file, where, text, o = {}) => items.push({ file, where, text, kind: "description", checkCore: true, ...o });
  const text = (f) => (files.includes(f) ? read(f) : null);
  const json = (f) => { try { const t = text(f); return t == null ? null : JSON.parse(t); } catch { return null; } };
  if (c.package_json !== false) {
    const p = json("package.json");
    if (p && "description" in p) add("package.json", "package.json description", p.description);
  }
  if (c.readme !== false) {
    const f = files.find((x) => /^readme(\.(md|markdown))?$/i.test(x));
    if (f) add(f, `${f} first paragraph`, firstParagraph(text(f)), { kind: "doc" });
  }
  for (const pat of c.docs ?? []) {
    const re = globRe(String(pat));
    for (const f of files.filter((x) => re.test(x))) add(f, `${f} first paragraph`, firstParagraph(text(f)), { kind: "doc" });
  }
  for (const j of c.json ?? []) {
    const d = json(j.file);
    if (d == null) continue;
    const kind = j.kind === "ui" || j.kind === "doc" ? j.kind : "description";
    const out = [];
    pick(d, String(j.path ?? "").split(".").filter(Boolean), "", out);
    for (const { at, text: t } of out) add(j.file, `${j.file}${at}`, t, { kind, checkCore: kind !== "ui" });
  }
  return items;
}

export function run({ cfg, files, read }) {
  const c = cfg?.grasp ?? {};
  const lim = {};
  if (Number.isFinite(c.core_words)) lim.coreWords = c.core_words;
  if (Number.isFinite(c.description_chars)) lim.description = c.description_chars;
  if (Number.isFinite(c.ui_chars)) lim.ui = c.ui_chars;
  if (Array.isArray(c.banned_extra)) lim.bannedExtra = c.banned_extra;
  const items = collect({ cfg, files, read });
  const findings = [];
  for (const it of items) {
    const fails = check(it.text, it, lim);
    for (const f of fails) findings.push({ file: it.file, line: 1, message: `grasp: ${it.where}: ${f}` });
  }
  const scored = items.filter((i) => i.checkCore && stripMd(i.text));
  const avg = scored.length ? Math.round(scored.reduce((a, i) => a + score(i.text, lim), 0) / scored.length) : null;
  return { pass: findings.length === 0, findings, info: { checked: items.length, score: avg }, note: avg == null ? undefined : `grasp score ${avg}/100 over ${scored.length} texts (reported only)` };
}
