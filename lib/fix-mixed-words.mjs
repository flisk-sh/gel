// The fixer for mixed-words: a phrase the glossary lists under _Fix_ becomes its term wherever a person reads it. A text is changed everywhere
// or nowhere: it can be the key of a translation, and a test can ask for it (docs/adr/0129).
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { readable, termsOf } from "../guards/mixed-words/index.mjs";
import { isTestPath } from "./fs.mjs";
import { parseGlossary, readShared } from "./glossary.mjs";
import { HOUSES } from "./houses.mjs";
import { canRead, changed, inTest, visibleWords } from "./visible-words.mjs";

const DATA = /\.(?:json|ya?ml|toml|po|properties)$/; // may hold the same text as a key or a value, and is not edited here
const LOCK = /(?:^|\/)(?:package-lock\.json|pnpm-lock\.yaml)$/;
const quoted = (text, whole) => ['"', "'", "`"].some((q) => text.includes(q + whole + q));

/** Pure: { texts: Map(file -> new text), fixed, unresolved }. `sources` and `tests` are Maps of file to text, `data` a list of texts. */
export function fixWords(terms, { sources, tests = new Map(), data = [] }) {
  const found = [...sources].map(([file, text]) => ({ file, text, places: visibleWords(file, text, terms) })).filter((f) => f.places.length);
  const why = new Map(); // a whole text that stays, and the reason
  for (const { text, places } of found) for (const p of places) {
    const next = changed(p.whole, [{ at: p.whole.indexOf(p.was), end: p.whole.indexOf(p.was) + p.was.length, next: p.next }]);
    if (p.compared) why.set(p.whole, "the program compares this text with something");
    else if (data.some((d) => quoted(d, p.whole))) why.set(p.whole, "a data file holds the same text, and GEL does not edit that");
    else if (['"', "'", "`"].some((q) => text.includes(`${q}${next}${q}:`) && text.includes(`${q}${p.whole}${q}:`))) why.set(p.whole, "both texts are keys here already");
  }
  const texts = new Map(), done = [], unresolved = [];
  for (const { file, text, places } of found) {
    const go = places.filter((p) => !why.has(p.whole));
    for (const p of places) if (why.has(p.whole)) unresolved.push({ file, line: p.line, why: why.get(p.whole) });
    if (go.length) texts.set(file, changed(text, go));
    done.push(...go);
  }
  if (done.length) for (const [file, text] of tests) {
    const next = inTest(text, done);
    if (next !== text) texts.set(file, next);
  }
  return { texts, fixed: done.length, unresolved };
}

/**
 * The repositories where code search finds a phrase the shared glossary lists under _Fix_: Cilytics reads no shared glossary. An unreadable or
 * empty list is an error, as a run that says "nothing to do" looks like a clean one.
 */
export async function reposWithWords({ repos, search, skip = new Set(), warn = () => {}, read = readShared }) {
  const url = HOUSES.flisk.settings.glossary;
  const phrases = parseGlossary(await read(url, (why) => warn(`glossary: ${why}`))).flatMap((t) => t.fix ?? []);
  if (!phrases.length) throw new Error(`no _Fix_ phrase could be read from ${url}`);
  const ours = new Set(repos.filter((r) => !r.archived && !r.fork && !skip.has(r.name)).map((r) => `${r.org}/${r.name}`));
  const found = phrases.flatMap((w) => search(`"${w}" org:flisk-sh`).map((i) => i.repository.full_name));
  return [...new Set(found)].filter((r) => ours.has(r));
}

export function fixMixedWords(root, _findings, files, ctx = {}) {
  const read = (f) => { try { return readFileSync(join(root, f), "utf8"); } catch { return ""; } };
  const load = (keep) => new Map(files.filter(keep).map((f) => [f, read(f)]));
  const terms = termsOf(files, read, ctx.glossary);
  if (!terms.some((t) => t.fix?.length)) return { files: [], fixed: 0, unresolved: [] };
  const { texts, fixed, unresolved } = fixWords(terms, {
    sources: load((f) => readable(f) && canRead(f)),
    tests: load((f) => isTestPath(f) && canRead(f)),
    data: [...load((f) => DATA.test(f) && !LOCK.test(f)).values()],
  });
  for (const [file, text] of texts) writeFileSync(join(root, file), text);
  return { files: [...texts.keys()], fixed, unresolved };
}
