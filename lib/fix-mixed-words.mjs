// The fixer for mixed-words: a phrase the glossary lists under _Fix_ becomes its term wherever a person reads it. A text is changed everywhere
// or nowhere: it can be the key of a translation, and a test can ask for it (docs/adr/0129).
import { readFileSync, writeFileSync } from "node:fs";
import { join, posix } from "node:path";
import { addressesOf, readable, termsOf } from "../guards/mixed-words/index.mjs";
import { isTestPath } from "./fs.mjs";
import { parseGlossary, readShared } from "./glossary.mjs";
import { HOUSES } from "./houses.mjs";
import { oldLinks, parseAddresses, pathRule } from "./page-address.mjs";
import { nearestTest } from "./site-chrome-test.mjs";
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

const MARK = "// Written by GEL (flisk-sh/gel ADR 0131)";
const pairsOf = (text) => { const m = /^const ADDRESSES(?:: string\[\]\[\])? = (\[.*\]);$/m.exec(text ?? ""); try { return m ? JSON.parse(m[1]) : []; } catch { return []; } };

/** Pure: a test that each moved route still takes both addresses (ADR 0037), as { path, content }, or null when the repository has no test. */
export function addressTest(rows, tree, read) {
  const near = nearestTest(rows[0][0], tree, read);
  if (!near) return null;
  const path = posix.join(near.dir, `one-address${near.ext}`);
  const old = read(path);
  if (old && !old.startsWith(MARK)) return null; // "" when there is no such file yet
  const all = [...new Map([...pairsOf(old), ...rows.map(([f, a, b]) => [posix.relative(near.dir, f), a, b])].map((r) => [r.join(" "), r])).values()];
  const ts = /ts$/.test(near.ext), node = near.runner === "node:test";
  return { path, content: `${MARK}. It reads the source: each route takes the new address and goes on taking the old one.
import { readFileSync } from "node:fs";
import { join } from "node:path";
${node ? 'import { test } from "node:test";\nimport assert from "node:assert/strict";' : `import { expect, test } from "${near.runner}";`}

const ADDRESSES${ts ? ": string[][]" : ""} = ${JSON.stringify(all)};

test("a moved page answers at its new address and at its old one", () => {
  const missing = ADDRESSES.filter(([file, ...both]) => both.some((a) => !new RegExp(\`["'\\x60]\${a}["'\\x60?#]\`).test(readFileSync(join(import.meta.dirname, file), "utf8"))));
  ${node ? "assert.deepEqual(missing, []);" : "expect(missing).toEqual([]);"}
});
` };
}

/** Pure: { texts, fixed, unresolved, rows } for the moves of lib/page-address.mjs. An address with a place no rule reads stays everywhere. */
export function moveAddresses(moves, read, tests = new Map()) {
  const places = [], unresolved = [], rows = [], gone = [];
  for (const m of moves) {
    if (m.stuck.length) { for (const s of m.stuck) unresolved.push({ ...s, why: `${m.from} stands in a way no rule reads, so none of it moved to ${m.to}` }); continue; }
    places.push(...m.places);
    gone.push(m);
    for (const p of m.places) if (p.next.startsWith("(")) rows.push([p.file, m.to, m.from]);
  }
  const texts = new Map();
  for (const file of new Set(places.map((p) => p.file))) texts.set(file, changed(read(file), places.filter((p) => p.file === file)));
  for (const [file, text] of tests) {
    let next = text;
    for (const m of gone) next = next.replace(new RegExp(`(["'\x60=])${m.from}(?=["'\x60?#])`, "g"), `$1${m.to}`);
    if (next !== text) texts.set(file, next);
  }
  return { texts, fixed: places.length, unresolved, rows: [...new Map(rows.map((r) => [r.join(" "), r])).values()] };
}

/** Pure: { texts, fixed } for links to old addresses of the sites that moved (ADR 0137). A test changes only for a link the program had. */
export function fixLinks(sources, tests = new Map()) {
  const texts = new Map(), done = new Map();
  let fixed = 0;
  for (const [file, text] of sources) {
    const places = oldLinks(text);
    if (!places.length) continue;
    for (const p of places) done.set(p.was, p.next);
    texts.set(file, changed(text, places));
    fixed += places.length;
  }
  for (const [file, text] of tests) {
    const places = oldLinks(text).filter((p) => done.get(p.was) === p.next);
    if (places.length) texts.set(file, changed(text, places));
  }
  return { texts, fixed };
}

/**
 * GitHub's code search as `q -> items`. Only the names are asked for, as whole answers of a common word are over the megabyte a child process
 * may print. A code search is allowed ten times a minute, so `pause` waits before each page; GitHub gives at most ten pages.
 */
export function codeSearch(api, pause) {
  return (q) => {
    const items = [];
    for (let page = 1; page <= 10; page++) {
      pause();
      const names = JSON.parse(api(`search/code?q=${encodeURIComponent(q)}&per_page=100&page=${page}`, "[.items[].repository.full_name]"));
      items.push(...names.map((full_name) => ({ repository: { full_name } })));
      if (names.length < 100) break;
    }
    return items;
  };
}

/**
 * The repositories where code search finds a phrase the shared glossary lists under _Fix_: Cilytics reads no shared glossary. An unreadable or
 * empty list is an error, as a run that says "nothing to do" looks like a clean one.
 */
export async function reposWithWords({ org, repos, search, skip = new Set(), warn = () => {}, read = readShared }) {
  const url = HOUSES.flisk.settings.glossary;
  const shared = await read(url, (why) => warn(`glossary: ${why}`));
  const phrases = parseGlossary(shared).flatMap((t) => t.fix ?? []);
  if (!phrases.length) throw new Error(`no _Fix_ phrase could be read from ${url}`);
  const ours = new Set(repos.filter((r) => !r.archived && !r.fork && !skip.has(r.name)).map((r) => `${org}/${r.name}`));
  const asked = [...phrases, ...parseAddresses(shared).map((a) => a.from)].map((w) => `"${w}"`);
  if (pathRule(shared)) asked.push('"flisk.si" "section="');
  const found = asked.flatMap((q) => search(`${q} org:flisk-sh`).map((i) => i.repository.full_name));
  return [...new Set(found)].filter((r) => ours.has(r));
}

export function fixMixedWords(root, _findings, files, ctx = {}) {
  const read = (f) => { try { return readFileSync(join(root, f), "utf8"); } catch { return ""; } };
  const load = (keep) => new Map(files.filter(keep).map((f) => [f, read(f)]));
  const terms = termsOf(files, read, ctx.glossary);
  const words = !terms.some((t) => t.fix?.length) ? { texts: new Map(), fixed: 0, unresolved: [] } : fixWords(terms, {
    sources: load((f) => readable(f) && canRead(f)),
    tests: load((f) => isTestPath(f) && canRead(f)),
    data: [...load((f) => DATA.test(f) && !LOCK.test(f)).values()],
  });
  for (const [file, text] of words.texts) writeFileSync(join(root, file), text);
  // after the words, on the text as it now is
  const moved = moveAddresses(addressesOf(files, read, ctx.glossary), read, load((f) => isTestPath(f) && canRead(f)));
  for (const [file, text] of moved.texts) writeFileSync(join(root, file), text);
  const links = pathRule(ctx.glossary) ? fixLinks(load((f) => readable(f) && canRead(f)), load((f) => isTestPath(f) && canRead(f))) : { texts: new Map(), fixed: 0 };
  for (const [file, text] of links.texts) writeFileSync(join(root, file), text);
  const out = new Set([...words.texts.keys(), ...moved.texts.keys(), ...links.texts.keys()]);
  const made = moved.rows.length ? addressTest(moved.rows, files, read) : null;
  if (made) { writeFileSync(join(root, made.path), made.content); out.add(made.path); }
  return { files: [...out], fixed: words.fixed + moved.fixed + links.fixed, unresolved: [...words.unresolved, ...moved.unresolved] };
}
