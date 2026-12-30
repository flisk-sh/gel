// Words on a page that the glossary wants changed: `_Fix_: log in` under **Sign in** (docs/adr/0129). Only what a person reads: a label or the start
// of a sentence in a string, in markup or in a translation key. Never a name in code, an address, or the middle of a sentence, where "the log in
// Tilt" is something else. No node imports: the guard uses it, and guards also run in a browser (ADR 0004).

const SCRIPT = /\.(?:[cm]?[jt]sx?|vue|svelte|astro)$/, MARKUP = /\.html?$/;
export const canRead = (f) => SCRIPT.test(f) || MARKUP.test(f);
/** A file of texts in one language that is not English: "Log in" is Dutch for "Sign in" too, so there only the English keys are ours. */
const FOREIGN = /(?:i18n|locales?|lang|langs|languages|translations?|messages|words)(?:[/._-]|$)(?!en\b)[a-z]{2}(?:[-_][A-Za-z]{2})?(?:\/|\.\w+$)/i;

// what may stand after the phrase for it to be an order to the reader: the end, a mark, or one of these words (Dutch "Log in om" is none)
const AFTER = /^(?:\s*(?:$|[<"'`.,!?…→]|\\n)|\s+(?:with|to|again|first|here|or|via|using)\b)/;
const START = /(?:^|[>"'`]|[.?!:·]\s)\s*$/;
// a text that a program compares with something: changing it could change what the program does
const COMPARED = /(?:[=!]==?|\bcase|\b(?:includes|startsWith|endsWith|indexOf|has|get|test|match|locator|getBy\w+|queryBy\w+|findBy\w+|querySelector\w*)\s*\()\s*["'`]$/;
// `"Sign in": "Log in"` and `nl: "Log in"`: the value of a translation. Its colon stands against the key; `a ? 'x' : 'Log in'` is a choice
const TRANSLATED = /(?:["'`\]]|\b(?!en\b)[a-z]{2}):\s*["'`]$/;

/** Pure: "sign in" written as `was` is: "Log in" gives "Sign in", "Log In" gives "Sign In". */
export function like(was, term) {
  const words = term.toLowerCase().split(" "), from = was.split(/\s+/);
  if (was === was.toUpperCase()) return term.toUpperCase();
  return words.map((w, i) => (/^\p{Lu}/u.test(from[Math.min(i, from.length - 1)]) ? w[0].toUpperCase() + w.slice(1) : w)).join(" ");
}

/** Pure: the whole text around a place, up to what ends it on both sides, as [from, to]. */
function around(text, at, end) {
  let from = at, to = end;
  while (from > 0 && !/[<>"`\n]/.test(text[from - 1]) && !(text[from - 1] === "'" && !/\w/.test(text[from - 2] ?? ""))) from--;
  while (to < text.length && !/[<>"`\n]/.test(text[to]) && !(text[to] === "'" && !/\w/.test(text[to + 1] ?? ""))) to++;
  return [from, to];
}

/**
 * Pure: the places in one file, as [{ at, end, line, was, next, whole, compared, term }]. `terms` as lib/glossary.mjs reads them, with `fix`.
 * `whole` is the text it is part of, which is how a translation key and its use are kept the same.
 */
export function visibleWords(file, text, terms) {
  const out = [];
  if (!canRead(file)) return out;
  const wanted = terms.filter((t) => t.fix?.length);
  for (const t of wanted) for (const phrase of t.fix) {
    const find = new RegExp(String.raw`\b${phrase.replace(/[^\p{L}\d ]/gu, String.raw`\$&`)}\b`, "giu");
    for (const m of text.matchAll(find)) {
      const at = m.index, end = at + m[0].length, before = text.slice(Math.max(0, at - 80), at), after = text.slice(end, end + 40);
      if (!START.test(before) || !AFTER.test(after)) continue;
      const label = />\s*$/.test(before) && /^\s*</.test(after);
      if (!/^\p{Lu}/u.test(m[0]) && !label) continue; // a search word or a list of words, not a text
      if (MARKUP.test(file) && !label && before.lastIndexOf(">") <= before.lastIndexOf("<") && !/\b(?:aria-label|title|alt|value|placeholder|content)=["'][^"']*$/.test(before)) continue;
      if (/^\s*(?:\/\/|\/?\*)/.test(text.slice(text.lastIndexOf("\n", at) + 1, at))) continue; // a comment
      const [from, to] = around(text, at, end), lead = text.slice(Math.max(0, from - 60), from), whole = text.slice(from, to);
      const key = /^["'`]\]?\s*:/.test(text.slice(to, to + 6));
      if (!key && (TRANSLATED.test(lead) || FOREIGN.test(file))) continue;
      if (t.except.some((e) => whole.toLowerCase().includes(e.toLowerCase()))) continue;
      out.push({ at, end, line: text.slice(0, at).split("\n").length, was: m[0], next: like(m[0], t.term), whole, compared: COMPARED.test(lead), term: t.term });
    }
  }
  return out.sort((a, b) => a.at - b.at);
}

/** Pure: `text` with those places changed. */
export function changed(text, places) {
  let out = text;
  for (const p of [...places].sort((a, b) => b.at - a.at)) out = out.slice(0, p.at) + p.next + out.slice(p.end);
  return out;
}

/** Pure: a test with the same texts changed, so it goes on asking for what the page says. `texts`: every whole text that was changed. */
export function inTest(text, places) {
  const wholes = places.map((p) => p.whole.toLowerCase()), hits = [];
  const phrases = new Map(places.map((p) => [p.was.toLowerCase(), p.term]));
  for (const [phrase, term] of phrases) for (const m of text.matchAll(new RegExp(String.raw`\b${phrase}\b`, "giu"))) {
    const rest = /^[^<>"'`/\\$\n)|]*/.exec(text.slice(m.index))[0].trim().toLowerCase();
    if (wholes.some((w) => w.includes(rest))) hits.push({ at: m.index, end: m.index + m[0].length, next: like(m[0], term) });
  }
  return changed(text, hits);
}
