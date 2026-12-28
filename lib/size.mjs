// How big a change is for the people who use the product: patch, minor or major (docs/adr/0108). Read from the diff, not from the title: a number
// that the author chooses would be "patch" every time. The author can raise it with a line "Size: major" in the description, never lower it.
// No node imports.
import { matchAny } from "./glob.mjs";
import { isBuild, isTest } from "./api-file.mjs";
import { isWrittenCode } from "./js-code.mjs";

export const SIZES = ["patch", "minor", "major"];
const SUPPORT = /(^|\/)(?:scripts|bench|examples?|fixtures?|docs|evals|\.github)\//;
const PATH = String.raw`["'\x60](\/[^"'\x60\s]*)["'\x60]`;
// what a visitor or a program can ask for: a comparison with the path, a router call, a <Route>
const ROUTES = [
  new RegExp(String.raw`\b(?:path|pathname|url\.pathname)\s*===?\s*${PATH}`, "g"),
  new RegExp(String.raw`\bcase\s+${PATH}\s*:`, "g"),
  new RegExp(String.raw`\b(?:app|router|api|server)\.(?:get|post|put|patch|delete|all|route)\(\s*${PATH}`, "g"),
  new RegExp(String.raw`<Route\b[^>]{0,200}?\bpath=\{?${PATH}`, "g"),
];
const COMMANDS = [/\.command\(\s*["'`]([a-z][\w:-]*)/g, /\b(?:cmd|command)\s*===?\s*["'`]([a-z][\w:-]*)["'`]/g];
const BUTTON = /<button\b/gi;
const PAGE = /(^|\/)(?:app\/(?:[^/]+\/)*page|pages\/(?!api\/|_)[^.]+)\.[jt]sx?$|(^|\/)(?:public|site|static)\/(?:[^/]+\/)*[^/]+\.html$/;
const DROP = /\bDROP\s+(?:TABLE|COLUMN)\b(?:\s+IF\s+EXISTS)?\s+["'`[]?(\w+)/gi;
const BREAKING = /^\w+(?:\([^)\n]*\))?!:/;
const FEATURE = /^feat(?:\([^)\n]*\))?:/;
// Words in a file's path, whole words or two in a row: src/author.js is not about sign-in.
const AREAS = [
  ["sign-in", new Set(["auth", "authn", "authz", "login", "signin", "session", "sessions", "oauth", "passkey", "passkeys", "password", "sso"])],
  ["money", new Set(["payment", "payments", "billing", "checkout", "stripe", "invoice", "invoices", "subscription", "subscriptions", "payout", "payouts", "refund", "refunds"])],
  ["personal data", new Set(["gdpr", "erase", "erasure", "person data", "personal data"])],
];

// A copy that GEL keeps the same in every repository. Its size was judged where the source changed.
const COPY = /^\/\/ gel:shared /;

const all = (text, patterns) => patterns.flatMap((re) => [...text.matchAll(re)].map((m) => m[1]));
const minus = (a, b) => { const has = new Set(b); return [...new Set(a)].filter((x) => !has.has(x)); };
const parse = (text) => { try { return JSON.parse(text ?? "{}") ?? {}; } catch { return {}; } };
const words = (file) => file.replace(/\.\w+$/, "").replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase().split(/[^a-z]+/);
const bins = (pkg) => (typeof pkg.bin === "string" ? [pkg.name ?? "bin"] : Object.keys(pkg.bin ?? {}));

/** Pure: what the author asks for in the description, or null. */
export function asked(claim) {
  for (const raw of String(claim ?? "").split(/\r?\n/)) {
    const line = raw.replace(/[*`_]/g, "").trim().toLowerCase();
    if (line.startsWith("size:")) { const s = line.slice(5).trim(); if (SIZES.includes(s)) return s; }
  }
  return null;
}

/**
 * { size, why: [text] }. `changes` and `readBase` as guards get them, `read(file)` is the file now. Null when there is no base to compare with.
 * What moved from one changed file to another is neither new nor gone. `copies` are globs of files whose source is in another repository.
 */
export function sizeOf({ changes, read, readBase, subjects, claim, copies = [] }) {
  if (!changes || !readBase) return null;
  const major = [], minor = [];
  const now = (c) => (c.status === "D" ? "" : read(c.file) ?? "");
  const old = (c) => (c.status === "A" ? "" : readBase(c.from ?? c.file) ?? "");
  const mine = changes.filter((c) => !c.same && !SUPPORT.test(c.file) && !isTest(c.file) && !isBuild(c.file) && !matchAny(copies, c.file) && !COPY.test(now(c)));
  const code = mine.filter((c) => isWrittenCode(c.file) || /\.(?:html|vue|svelte|astro)$/.test(c.file)).map((c) => ({ file: c.file, now: now(c), old: old(c) }));
  const after = code.map((c) => c.now).join("\n"), before = code.map((c) => c.old).join("\n");

  for (const [what, patterns] of [["address", ROUTES], ["command", COMMANDS]]) {
    const has = all(after, patterns), had = all(before, patterns);
    for (const x of minus(has, had)) minor.push(`a new ${what}: ${x}`);
    // still written there in quotes: it is served in another way, such as from a list
    for (const x of minus(had, has).filter((v) => !["'", '"', "`"].some((q) => after.includes(q + v + q)))) major.push(`a ${what} is gone: ${x}`);
  }
  for (const c of mine.filter((x) => PAGE.test(x.file))) {
    if (c.status === "A") minor.push(`a new page: ${c.file}`);
    if (c.status === "D") major.push(`a page is gone: ${c.file}`);
  }
  for (const c of code) {
    const more = (c.now.match(BUTTON)?.length ?? 0) - (c.old.match(BUTTON)?.length ?? 0);
    if (more > 0) minor.push(`a new button in ${c.file}`);
  }
  for (const c of mine.filter((x) => /(^|\/)package\.json$/.test(x.file))) {
    const a = parse(old(c)), b = parse(now(c));
    for (const d of minus(Object.keys(b.dependencies ?? {}), Object.keys(a.dependencies ?? {}))) minor.push(`a new dependency: ${d}`);
    for (const d of minus(bins(b), bins(a))) minor.push(`a new command: ${d}`);
    if (c.status !== "D") for (const d of minus(bins(a), bins(b))) major.push(`a command is gone: ${d}`);
  }
  const sql = mine.filter((c) => /\.(?:sql|[cm]?[jt]s)$/.test(c.file));
  for (const x of minus(all(sql.map(now).join("\n"), [DROP]), all(sql.map(old).join("\n"), [DROP]))) major.push(`stored data is dropped: ${x}`);
  for (const [area, names] of AREAS) {
    const hit = mine.find((c) => (isWrittenCode(c.file) || c.file.endsWith(".sql")) && words(c.file).some((w, i, list) => names.has(w) || names.has(`${w} ${list[i + 1]}`)));
    if (hit) major.push(`${area}: ${hit.file}`);
  }
  if (subjects?.some((s) => BREAKING.test(s))) major.push("a commit is marked as breaking");

  // A title only raises. Without this, 44 of 379 changes that call themselves a feature were a patch: a new option or a new list has no sign above.
  if (!major.length && !minor.length && mine.length && subjects?.some((s) => FEATURE.test(s))) minor.push("a commit calls it a feature");

  const wants = asked(claim);
  const found = major.length ? "major" : minor.length ? "minor" : "patch";
  if (wants && SIZES.indexOf(wants) > SIZES.indexOf(found)) return { size: wants, why: ["the description asks for it", ...minor] };
  return { size: found, why: major.length ? major : minor };
}

const GATES = {
  minor: "Before it goes live: open it on a phone and a desktop, and press each new button.",
  major: "Before it goes live: all of minor, a person tries it, the way back is tried first, and there is a note for users. It waits for the owner.",
};
/** Pure: the lines of the report, or none for a patch or without a diff. */
export function sizeLines(s) {
  if (!s) return [];
  if (s.size === "patch") return ["Size: **patch**. Nothing new to use and nothing gone."];
  const shown = s.why.slice(0, 5).map((w) => w.replace(/[`|<>\r\n]/g, " "));
  return [`Size: **${s.size}**. ${shown.join("; ")}${s.why.length > 5 ? `; and ${s.why.length - 5} more` : ""}. ${GATES[s.size]}`];
}
