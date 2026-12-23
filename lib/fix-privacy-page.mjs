// The autofix's fixer for the privacy-page guard: write PRIVACY.md for a Worker repo from facts found in the repo, and only those facts.
//   tables and columns (any .sql file, CREATE TABLE in code), wrangler bindings, browser storage keys, cookie names and lifetimes, hosts the code calls or loads, public wording, sign-in, an issues link.
// A section with no facts says that GEL could not read it, never that nothing is stored. A marker (`gel:privacy facts=<hash>`) records the facts the page was written from: the
// page is rewritten only when they change, so a second run changes nothing. A PRIVACY.md without the marker was written by a person and is never touched.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { execFileSync } from "node:child_process";
import { walk } from "./fs.mjs";
import { planServe } from "./privacy-served.mjs";
import { collectFacts, factsHash, MARKER } from "../guards/privacy-page/index.mjs";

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
  writeFileSync(path, text);
  // the same run serves it at /privacy (lib/privacy-served.mjs): the static page, the assets folder in wrangler.toml, the footer link
  const served = planServe((f) => (f === "PRIVACY.md" ? text : read(f)), files, { footer: false });
  const extra = [];
  for (const f of served.files ?? []) {
    mkdirSync(dirname(join(root, f.path)), { recursive: true });
    writeFileSync(join(root, f.path), f.content);
    extra.push(f.path);
  }
  // the guards read tracked files (git ls-files), so a new file must be known to git before they judge the result
  try { execFileSync("/usr/bin/git", ["add", "-N", "--", "PRIVACY.md", ...extra], { cwd: root, stdio: "ignore" }); } catch { /* not a git checkout: the guards walk the folder */ }
  return { files: ["PRIVACY.md", ...extra], fixed: 1, unresolved: [] };
}
