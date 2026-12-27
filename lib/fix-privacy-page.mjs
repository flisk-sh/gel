// The autofix's fixer for the privacy-page guard: write PRIVACY.md for a Worker repo from facts found in the repo, and only those facts.
//   tables and columns (any .sql file, CREATE TABLE in code), wrangler bindings, browser storage keys, cookie names and lifetimes, hosts the code calls or loads, public wording, sign-in, an issues link.
// A section with no facts says that GEL could not read it, never that nothing is stored. A marker (`gel:privacy facts=<hash>`) records the facts the page was written from: the
// page is rewritten only when they change, so a second run changes nothing. A PRIVACY.md without the marker was written by a person and is never touched.
// A person may also add words to a page with the marker. `keepWords` carries them into the new page: only the lines GEL wrote itself are replaced (videos#69 and bot#101 lost such words).
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { execFileSync } from "node:child_process";
import { walk } from "./fs.mjs";
import { collectFacts, factsHash, hash, MARKER } from "../house/flisk/privacy-page/index.mjs";

// A section with no facts must not read as "nothing is stored": GEL reads only some places, and says which. The words are fixed so a test can hold them.
const NONE = "GEL found nothing here in the code it can read.";
const UNREAD_STORED = "GEL found no database tables, bindings or browser storage keys in the code it can read (SQL files, `CREATE TABLE` statements, `wrangler` bindings, `localStorage`, `sessionStorage` and IndexedDB calls). This does not mean nothing is stored: what the app keeps is unread.";
const UNREAD_COOKIES = "GEL found no cookie names in the code it can read. This does not mean no cookie is set: a name built at run time is unread.";
const list = (a) => a.map((x) => `\`${x}\``).join(", ");

export function render(facts, { repo, date } = {}) {
  const out = [];
  const b = facts.bindings ?? { d1: [], kv: [], r2: [], durableObjects: [], queues: [] };
  const bs = facts.browserStorage ?? { localStorage: [], sessionStorage: [], indexedDB: [] };
  out.push("# Privacy", "", `<!-- gel:privacy facts=${factsHash(facts)} -->`, "",
    "This page says what this app stores and who it talks to. GEL wrote it from what the code does, so it only lists what the code shows. Where GEL could not read a fact, the page says so.", "");
  out.push("## What is stored", "");
  const t = Object.entries(facts.tables);
  let any = false;
  if (t.length) { any = true; out.push("The database holds these tables and fields:", ""); for (const [n, cols] of t) out.push(`- \`${n}\`: ${cols.length ? cols.join(", ") : "fields unread"}`); out.push(""); }
  if (b.d1.length && !t.length) { any = true; out.push(`The database ${list(b.d1)} is bound, but GEL could not read its tables: no SQL file or \`CREATE TABLE\` was found. What it holds is unread.`, ""); }
  for (const [label, names] of [["Key-value store", b.kv], ["File store (R2 bucket)", b.r2], ["Durable Object", b.durableObjects], ["Queue", b.queues]]) {
    if (names.length) { any = true; out.push(`${label}: ${list(names)}. It is in use, but GEL could not read what is kept in it.`, ""); }
  }
  for (const [label, keys] of [["`localStorage` (stays on the device until cleared)", bs.localStorage], ["`sessionStorage` (cleared when the tab closes)", bs.sessionStorage], ["IndexedDB database", bs.indexedDB]]) {
    if (keys.length) { any = true; out.push(`In the browser, ${label}: ${list(keys)}.`, ""); }
  }
  if (!any) out.push(UNREAD_STORED, "");
  out.push("## Cookies", "");
  if (facts.cookies.length) {
    out.push(`The app sets ${facts.cookies.length === 1 ? "this cookie" : "these cookies"}:`, "");
    for (const c of facts.cookies) out.push(`- \`${c}\`: ${Object.hasOwn(facts.lifetimes, c) ? `kept for ${facts.lifetimes[c].join(" or ")}` : "GEL could not read how long it is kept"}`);
  } else out.push(UNREAD_COOKIES);
  out.push("", "## Other services", "");
  if (facts.thirdParty.length) {
    out.push("The code calls or loads these hosts:", "");
    for (const h of facts.thirdParty) out.push(`- ${h}${facts.scripts.some((s) => s.startsWith(h + "/")) ? ` (a script: ${facts.scripts.filter((s) => s.startsWith(h + "/")).join(", ")})` : ""}`);
  } else if (!facts.fliskSans) out.push(NONE);
  if (facts.fliskSans) out.push(...(facts.thirdParty.length ? [""] : []), "The typeface, Flisk Sans, loads from GitHub (raw.githubusercontent.com, with its stylesheet from flisk.si), so GitHub receives your IP address.");
  out.push("", "## Signing in", "");
  out.push(facts.signIn ? `Sign-in goes through ${facts.signIn.host}${facts.signIn.github ? " (GitHub)" : ""}.` : NONE);
  out.push("", "## What is public", "");
  if (facts.publicText.length) for (const s of facts.publicText) out.push(`- ${s}`); else out.push(NONE);
  out.push("", "## Contact", "");
  out.push(repo ? `Questions or a request to remove your data: open an issue at https://github.com/${repo}/issues.` : "GEL could not read a contact for this repository.");
  out.push("", `Last generated: ${date ?? new Date().toISOString().slice(0, 10)}`, "");
  return out.join("\n");
}

// Which lines of a page are GEL's: the page ends with a comment that holds a hash of each line GEL wrote. Pages from before that comment are read by the shape of the lines.
const WROTE = /<!--\s*gel:wrote ([0-9a-f ]+?)\s*-->/;
const OLD_SHAPES = [
  /^# Privacy$/, /^This page says what this app stores and who it talks to\. GEL wrote it from what the code does, so it only lists what the code shows\.(?: Where GEL could not read a fact, the page says so\.)?$/,
  /^GEL (?:found (?:no|nothing) |could not read )[^`]*(?:`[^`]*`[^`]*)*$/, /^Not found in the code\.$/, /^The database (?:holds these tables and fields:|`[^`]+`(?:, `[^`]+`)* is bound, but GEL could not read its tables: .*)$/,
  /^(?:Key-value store|File store \(R2 bucket\)|Durable Object|Queue): .* It is in use, but GEL could not read what is kept in it\.$/, /^In the browser, (?:`localStorage`|`sessionStorage`|IndexedDB database)[^:]*: (?:`[^`]+`(?:, )?)+\.$/,
  /^The app sets (?:this cookie|these cookies):$/, /^The code calls or loads these hosts:$/, /^The typeface, Flisk Sans, loads from GitHub \(raw\.githubusercontent\.com, with its stylesheet from flisk\.si\), so GitHub receives your IP address\.$/,
  /^Sign-in goes through \S+(?: \(GitHub\))?\.$/, /^Questions or a request to remove your data: open an issue at \S+\/issues\.$/, /^Last generated: [\d-]+$/,
  /^- `[^`]+`: (?:kept for [\d a-z]+|GEL could not read how long it is kept)$/, /^- [a-z\d-]+(?:\.[a-z\d-]+)+(?: \(a script: [^)]*\))?$/,
];
const TABLE_LINE = /^- `[^`]+`: (?:fields unread|\w+(?:, \w+)*)$/;
const TITLES = new Set(["What is stored", "Cookies", "Other services", "Signing in", "What is public", "Contact"].map((t) => `## ${t}`));
const isComment = (l) => MARKER.test(l) || WROTE.test(l);
const lines = (page) => page.split("\n").map((l) => l.trimEnd());
const signed = (page) => `${page.trimEnd()}\n\n<!-- gel:wrote ${[...new Set(lines(page).filter((l) => l && !isComment(l)).map(hash))].join(" ")} -->\n`;

/** The sections of a page: `title` is the heading line ("" before the first), `blocks` its paragraphs, each a list of lines. */
function sections(page) {
  const out = [{ title: "", blocks: [] }];
  let block = null, fence = false;
  for (const l of lines(page)) {
    if (/^\s*(?:```|~~~)/.test(l)) fence = !fence;
    if (!fence && /^## /.test(l)) { out.push({ title: l, blocks: [] }); block = null; continue; }
    if (!l) { if (fence && block) block.push(l); else block = null; continue; }
    if (!block) out.at(-1).blocks.push(block = []);
    block.push(l);
  }
  return out;
}

// what a list line is about: the first name in it, `like this` or a host
const subject = (l) => /^[-*] (?:`([^`]+)`|([a-z\d-]+(?:\.[a-z\d-]+)+))/.exec(l)?.slice(1).find(Boolean);

/** The new page `next` with every word a person wrote in the old page `had`, in its own section. A person's words on a subject win over GEL's own line about it. */
export function keepWords(had, next) {
  const wrote = WROTE.exec(had)?.[1].split(" ");
  const mine = (l, title) => !l || isComment(l) || (wrote ? wrote.includes(hash(l)) : OLD_SHAPES.some((s) => s.test(l)) || (title === "## What is stored" && TABLE_LINE.test(l)));
  const page = sections(next);
  let after = page[0];
  for (const old of sections(had)) {
    const into = page.find((s) => s.title === old.title);
    // a heading GEL does not write belongs to a person, and so does all that is under it
    if (!into && !TITLES.has(old.title)) { page.splice(page.indexOf(after) + 1, 0, after = { title: old.title, blocks: old.blocks }); continue; }
    if (!into) continue;
    after = into;
    for (const block of old.blocks) {
      const words = block.filter((l) => !mine(l, old.title) && !into.blocks.some((b) => b.includes(l)));
      if (!words.length) continue;
      const rest = [];
      for (const l of words) {
        const about = subject(l), beside = about && old.blocks.flat().some((x) => x !== l && subject(x) === about && (mine(x, old.title) || into.blocks.some((b) => b.includes(x)))); // both lines stood in the old page: both stay
        const spot = into.blocks.flatMap((b) => b.map((x, i) => ({ b, i, x }))).find(({ x }) => !isComment(x) && ((about && !beside && subject(x) === about) || l.startsWith(x)));
        if (spot) spot.b[spot.i] = l; else rest.push(l);
      }
      const inList = rest.length && rest.every((l) => /^[-*] /.test(l)) && into.blocks.findLast((b) => /^[-*] /.test(b.at(-1)));
      if (inList) inList.push(...rest); else if (rest.length) into.blocks.push(rest);
      // GEL's line on browser storage says "until cleared": it does not repeat a key that the person's own words explain
      const named = new Set([...words.join(" ").matchAll(/`([^`]+)`/g)].map((m) => m[1]));
      into.blocks = into.blocks.map((b) => b.flatMap((x) => {
        const m = words.includes(x) ? null : /^(In the browser, .*: )((?:`[^`]+`(?:, )?)+)\.$/.exec(x);
        if (!m) return [x];
        const keys = m[2].split(", ").filter((k) => !named.has(k.slice(1, -1)));
        return keys.length ? [`${m[1]}${keys.join(", ")}.`] : [];
      })).filter((b) => b.length);
    }
  }
  return `${page.map((s) => [s.title, ...s.blocks.map((b) => b.join("\n"))].filter(Boolean).join("\n\n")).join("\n\n")}\n`;
}

// findings: privacy-page findings (from the guard). Returns { files, fixed, unresolved }.
export function fixPrivacyPage(root, findings, { repo = process.env.GITHUB_REPOSITORY, date } = {}) {
  if (!findings.length) return { files: [], fixed: 0, unresolved: [] };
  const files = walk(root);
  const read = (f) => { try { return readFileSync(join(root, f), "utf8"); } catch { return null; } };
  const facts = collectFacts(files, read);
  const path = join(root, "PRIVACY.md");
  const stale = findings.find((f) => /stale/.test(f.message))?.file;
  if (stale && stale !== "PRIVACY.md") return { files: [], fixed: 0, unresolved: [{ file: stale, line: 1, why: "the privacy page is not at the repo root; regenerate it by hand" }] };
  if (existsSync(path) && !MARKER.test(read("PRIVACY.md") ?? "")) return { files: [], fixed: 0, unresolved: [{ file: "PRIVACY.md", line: 1, why: "written by a person, not touched" }] };
  const text = render(facts, { repo, date });
  const had = read("PRIVACY.md");
  if (had !== null && factsHash(facts) === MARKER.exec(had)?.[1]) return { files: [], fixed: 0, unresolved: [] };
  // the hashes are of GEL's own lines only, so that the person's words stay the person's at the next change too
  const wrote = WROTE.exec(signed(text))[0];
  writeFileSync(path, had === null ? signed(text) : `${keepWords(had, text).trimEnd()}\n\n${wrote}\n`);
  // the guards read tracked files (git ls-files), so a new file must be known to git before they judge the result
  try { execFileSync("/usr/bin/git", ["add", "-N", "--", "PRIVACY.md"], { cwd: root, stdio: "ignore" }); } catch { /* not a git checkout: the guards walk the folder */ }
  return { files: ["PRIVACY.md"], fixed: 1, unresolved: [] };
}
