// The ethics gate for a pull request from outside: do we trust who it is from, and is it good for us at all? (docs/adr/0120, flisk-sh/connectors
// ADR 0174). Pure. The list and the check of a place are shared with our sites; the signs below are only about pull requests.
// A sign never blocks. It says why something stays "unknown" and what a person should look at first.
import { judge } from "../templates/shared/ethics/ethics.js";

const none = () => ({ domains: [], archive: [], github: [] });
/** The list to use when it cannot be read: then nobody is trusted. */
export const NOBODY = { version: 1, trusted: none(), anybody: [], blocked: none() };

const lines = (patch, mark) => String(patch ?? "").split("\n").filter((l) => l[0] === mark && !l.startsWith(mark.repeat(3))).map((l) => l.slice(1));
const URLS = /https?:\/\/[^\s"'`<>()[\]{}\\|]+/gi;
const NOT_A_PLACE = /(^|\.)(example\.(com|org|net)|localhost|shields\.io|schema\.org|w3\.org)$|\.example$/i;

/** The web addresses that a change adds and that were not in what it removes, each once. */
export function addedLinks(files) {
  const found = (mark) => files.flatMap((f) => lines(f.patch, mark)).flatMap((l) => l.match(URLS) ?? []).map((u) => u.replace(/[.,;:!?]+$/, ""));
  const had = new Set(found("-"));
  return [...new Set(found("+"))].filter((u) => !had.has(u) && URL.canParse(u) && !NOT_A_PLACE.test(new URL(u).hostname));
}

const plain = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, "");
const GITHUB = /^(?:www\.)?github\.com$/i;
/** Does this address belong to the account that sent it? By its GitHub account, or by a name that both share. */
export function ownLink(address, author) {
  const url = new URL(address), me = plain(author);
  if (GITHUB.test(url.hostname)) return plain(url.pathname.split("/")[1]) === me;
  // "shop.acme.co.uk" -> shop, acme. Short names are in too many words to mean anything.
  return url.hostname.split(".").slice(0, -1).map(plain).some((part) => part.length >= 5 && (me.includes(part) || (me.length >= 5 && part.includes(me))));
}

// On GitHub the account is the place, not github.com.
const placeOf = (address) => { const { hostname, pathname } = new URL(address); return GITHUB.test(hostname) ? `github.com/${pathname.split("/")[1]}` : hostname; };

const REMOVED = 5;
const named = (text, file) => text.includes(file.toLowerCase()) || text.includes(file.split("/").pop().toLowerCase());
/** Files it takes lines out of without a word about them in the title or the description. */
export const silentRemovals = ({ title, body, files }) => {
  const text = `${title}\n${body}`.toLowerCase();
  return files.filter((f) => (f.status === "removed" || f.deletions - f.additions >= REMOVED) && !named(text, f.filename)).map((f) => f.filename);
};

const same = (p) => `${p.author.toLowerCase()} ${p.title.toLowerCase().replace(/\s+/g, " ").trim()}`;

/** pull: { repo, author, title, body, files: `pulls/{n}/files`, changed }. twins: in how many repositories the author sent the same title. */
export function judgePull(pull, rules, twins = 1) {
  const from = judge(`github:${pull.author || "?"}`, rules);
  const links = addedLinks(pull.files);
  const bad = links.filter((l) => judge(l, rules) === "blocked");
  if (from === "blocked") return { answer: "blocked", why: ["its author is on the blocked list"] };
  if (bad.length) return { answer: "blocked", why: [`it links to a blocked place: ${placeOf(bad[0])}`] };
  if (from === "trusted") return { answer: "trusted", why: ["its author is on the list"] };
  const why = [];
  const own = links.filter((l) => ownLink(l, pull.author));
  const fresh = [...new Set(links.filter((l) => !own.includes(l) && judge(l, rules) === "unknown").map(placeOf))];
  const silent = silentRemovals(pull);
  if (own.length) why.push(`it adds something of its own author: ${[...new Set(own.map(placeOf))].join(", ")}`);
  if (silent.length) why.push(`it takes out things that its description does not name: ${silent.slice(0, 3).join(", ")}${silent.length > 3 ? ` and ${silent.length - 3} more` : ""}`);
  if (twins > 1) why.push(`the same title went to ${twins} repositories`);
  if (fresh.length) why.push(`it links to places nobody has looked at: ${fresh.slice(0, 3).join(", ")}${fresh.length > 3 ? ` and ${fresh.length - 3} more` : ""}`);
  if (pull.files.length < (pull.changed ?? 0) || pull.files.some((f) => f.changes > 0 && f.patch === undefined)) why.push("not all of it could be read");
  return { answer: "unknown", why: why.length ? why : ["nobody has looked at its author yet"] };
}

/** The same for all open ones together, which is what shows a text that was sent around. */
export function judgePulls(pulls, rules) {
  const where = new Map();
  for (const p of pulls) where.set(same(p), new Set([...(where.get(same(p)) ?? []), p.repo]));
  return pulls.map((p) => ({ ...p, ...judgePull(p, rules, where.get(same(p)).size) }));
}
