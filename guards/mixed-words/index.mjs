// No node imports here: this file also runs in a browser. `read(file)` returns the file text or null.
//
// One idea, one word. The glossary says which: `**Team**:` with `_Avoid_: organization, tenant` under it (lib/glossary.mjs). A plain search
// for "organization" would flag GitHub's, and "company" is mostly just a company, so a word alone is never a finding. What is one: a name
// that exists twice, once with each word. `teamId` beside `orgId`, "Create team" beside "Create organization", "Team page" beside "org page".
// A phrase under `_Fix_:` needs no pair where a person reads it, and GEL changes it there itself (lib/visible-words.mjs, docs/adr/0129).
// An avoided word in backticks is exact code and needs no such pair. One that ends in `_` is the start of an id: "org_1", `org_${id}`.
import { isTestPath } from "../../lib/fs.mjs";
import { isGlossary, joinGlossaries, parseGlossary } from "../../lib/glossary.mjs";
import { addressPlan, parseAddresses, pathRule, queryPages } from "../../lib/page-address.mjs";
import { visibleWords } from "../../lib/visible-words.mjs";

export const name = "mixed-words";

const CODE = /\.(?:[cm]?[jt]sx?|vue|svelte|astro|html?|py|go|rb|java|kt|cs|php|rs|sql|graphql|proto)$/;
// built, copied or generated files, and what is history: a migration that ran and a decision keep the words of their day
const NOT_OURS = /(?:^|\/)(?:node_modules|vendor|dist|build|_site|coverage|migrations|adr|fixtures|archive)\/|\.(?:min|generated|d)\.[a-z]+$|(?:^|\/)CHANGELOG/i;
const COMMENT = /^\s*(?:\/\/|\/?\*|#|--|<!--)/;
const PER_NAME = 3; // places shown for one name in one file

/** Pure: "createOrgId", "org_id" and "Create org" as lower-case words. */
export const split = (s) => s.replace(/([a-z\d])([A-Z])/g, "$1 $2").replace(/([A-Z])(?=[A-Z][a-z])/g, "$1 ").toLowerCase().split(/[^\p{L}\d]+/u).filter(Boolean);
const plural = (w) => /[^s]s$/.test(w) && w.length > 3;
const one = (w) => (plural(w) ? w.replace(/ies$/, "y").replace(/s$/, "") : w);
const forms = (word) => split(word).map(one).join(" ");

const NAME = /[A-Za-z_$][\w$]*/g;
const STRING = /(["'`])([^"'`\\\n<>{}$]{3,60})\1|>([^<>{}\n]{3,60})</g;

/** Pure: the names on a line that are made of two to five words: identifiers, and short texts such as the label of a button. */
function* namesOn(line) {
  for (const m of line.matchAll(NAME)) {
    const parts = split(m[0]);
    if (parts.length > 1 && parts.length < 6) yield nameOf(m[0], parts);
  }
  for (const m of line.matchAll(STRING)) {
    const text = (m[2] ?? m[3]).trim(), parts = split(text);
    if (/\s/.test(text) && parts.length > 1 && parts.length < 6) yield nameOf(text, parts);
  }
}

/** Pure: a name as { text, parts, raw, style }. Two names are only alike in one style: `org_id` beside `teamId` is mostly somebody else's API. */
const nameOf = (text, raw) => ({ text, raw, parts: raw.map(one), style: /\s/.test(text) ? "text" : /[a-z]/.test(text) ? (text.includes("_") ? "snake" : "camel") : "upper" });

/** Pure: what is left of a name without `word`, with its style and number, or null when the word is not in it.
 * Only the last word of a phrase has a plural: `logsOn` is not "log on". */
function without({ parts, raw, style }, word) {
  const w = word.split(" ");
  for (let i = 0; i + w.length <= parts.length; i++) {
    if (w.every((x, k) => (k === w.length - 1 ? parts : raw)[i + k] === x)) return [style, ...parts.slice(0, i), plural(raw[i + w.length - 1]) ? "<many>" : "<one>", ...parts.slice(i + w.length)].join(" ");
  }
  return null;
}
/** Words that say nothing about a thing: `typeOf` beside `kindOf` is no pair. A name that is the word and nothing else is one: "Log out" beside "Sign out". */
const EMPTY = /^\w+(?: (?:<one>|<many>|of|is|has|to|in|by|for|the|a|an|my|on))+$/;

const escaped = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Pure: finds this very code. `org_` is only the start of an id: a column `org_id` is a name, and `org_slug` is mostly somebody else's API. */
const exactly = (code) => new RegExp(code.endsWith("_") ? String.raw`(?<=["'\x60])${escaped(code)}(?=["'\x60\d]|\$\{)` : String.raw`(?<![\w$-])${escaped(code)}(?![\w$-])`);
export const readable = (f) => CODE.test(f) && !NOT_OURS.test(f) && !isTestPath(f);

/** Pure: every use of an avoided word, as [{ file, line, text, term, twin }]. `sources`: [{ file, text }]. */
export function uses(terms, sources) {
  const rules = terms.map((t) => ({
    term: t.term.replaceAll("`", ""),
    good: forms(t.term),
    bad: t.avoid.filter((w) => !w.startsWith("`")).map(forms).filter((w) => w && w !== forms(t.term)),
    exact: t.avoid.filter((w) => w.startsWith("`")).map((w) => exactly(w.slice(1, -1))),
    except: (t.except ?? []).map((w) => forms(w.replaceAll("`", "")).replaceAll(" ", "")).filter(Boolean),
    seen: new Map(), found: [],
  }));
  const allowed = (r, n) => r.except.some((e) => n.parts.join("").includes(e)); // "GitHub" is one word in a text and two in a name
  for (const { file, text } of sources) text.split("\n").forEach((line, i) => {
    if (COMMENT.test(line) || line.length > 2000 || /NOSONAR/.test(line)) return;
    const names = [...namesOn(line)];
    for (const r of rules) {
      for (const n of names) {
        const good = without(n, r.good);
        if (good !== null) { if (!r.seen.has(good)) r.seen.set(good, n.text); continue; }
        for (const w of r.bad) {
          const rest = without(n, w);
          if (rest !== null && !(rest.split(" ").length > 2 && EMPTY.test(rest)) && !allowed(r, n)) { r.found.push({ file, line: i + 1, text: n.text, rest }); break; }
        }
      }
      for (const e of r.exact) {
        const m = e.exec(line);
        const whole = m && /^[\w$-]+/.exec(line.slice(m.index))[0];
        if (m && !allowed(r, nameOf(whole, split(whole)))) r.found.push({ file, line: i + 1, text: whole });
      }
    }
  });
  return rules.flatMap((r) => r.found.filter((f) => f.rest === undefined || r.seen.has(f.rest)).map((f) => ({ file: f.file, line: f.line, text: f.text, term: r.term, twin: f.rest === undefined ? null : r.seen.get(f.rest) })));
}

/** Pure: the terms that hold in a repository, from the shared text and the file of its own. */
export function termsOf(files, read, shared) {
  const file = files.find(isGlossary);
  return joinGlossaries(parseGlossary(shared), parseGlossary(file && read(file)));
}

const CONFIG = /(?:^|\/)(?:wrangler\.(?:toml|jsonc?)|_redirects|_routes\.json|vercel\.json|netlify\.toml)$/;
/** Pure: the addresses to move in this repository, from the same glossaries as the words. */
export function addressesOf(files, read, shared) {
  const file = files.find(isGlossary);
  const table = [...parseAddresses(shared), ...parseAddresses(file && read(file))];
  if (!table.length) return [];
  const load = (keep) => new Map(files.filter(keep).map((f) => [f, read(f) ?? ""]));
  return addressPlan(table, load((f) => readable(f)), load((f) => CONFIG.test(f)));
}

const message = (u) => (u.query
  ? `"${u.text}" names a page after the question mark: the glossary says a page has its own path`
  : u.address
  ? `"${u.text}" is an old address: the glossary says ${u.term}`
  : u.twin
  ? `"${u.text}" and "${u.twin}" are two words for one thing: the glossary says ${u.term}`
  : `"${u.text}" is a word the glossary avoids: it says ${u.term}`);

/**
 * With a base to compare with, only what the pull request adds: a name its file did not have before. Without one, everything, as a warning
 * at any level: words from before the rule are renamed when somebody is there anyway, not because a build went red.
 */
export function run({ files, read, ctx = {}, changes, readBase }) {
  const terms = termsOf(files, read, ctx?.glossary);
  const moves = addressesOf(files, read, ctx?.glossary);
  const paths = pathRule(ctx?.glossary);
  if (!terms.length && !moves.length && !paths) return { pass: true, findings: [] };
  const sources = files.filter(readable).map((f) => ({ file: f, text: read(f) })).filter((s) => s.text != null);
  const seen = sources.flatMap((s) => visibleWords(s.file, s.text, terms).map((v) => ({ file: s.file, line: v.line, text: v.whole.trim().slice(0, 80), term: v.term, twin: null })));
  const at = new Set(seen.map((u) => `${u.file}\0${u.line}\0${u.term}`));
  let found = [...uses(terms, sources).filter((u) => !at.has(`${u.file}\0${u.line}\0${u.term}`)), ...seen];
  for (const m of moves) for (const p of m.places) found.push({ file: p.file, line: p.line, text: p.was.replace(/^["'`]/, ""), term: m.to, twin: null, address: true });
  if (paths) found.push(...queryPages(sources).map((q) => ({ ...q, term: null, twin: null, query: true })));
  const compared = Boolean(changes && readBase);
  if (compared) {
    const from = new Map(changes.filter((c) => c.status !== "D").map((c) => [c.file, c.status === "A" ? null : c.from ?? c.file]));
    const before = new Map([...from].map(([f, was]) => [f, was ? readBase(was) ?? "" : ""]));
    found = found.filter((u) => before.has(u.file) && !before.get(u.file).includes(u.text));
  }
  const count = new Map(), findings = [];
  for (const u of found) {
    const k = `${u.file}\0${u.text}`, n = (count.get(k) ?? 0) + 1;
    count.set(k, n);
    if (n <= PER_NAME) findings.push({ file: u.file, line: u.line, message: message(u) });
  }
  return { pass: findings.length === 0, findings, ...(!compared && findings.length && { advisory: true }) };
}
