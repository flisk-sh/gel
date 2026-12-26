// The gate: when one Worker's traffic jumps, turn on Cloudflare's managed challenge for that site, and take it off again when
// the crowd is gone (docs/adr/0063-the-gate-challenges-a-site-whose-traffic-jumps.md). Pure functions; scripts/quota-gate.mjs
// reads Cloudflare and changes the one rule that is the gate's own.
import { LIMIT, TOTAL_ALARM, quiet } from "./quota-watch.mjs";

export const FLOOR = 1_000; // requests in the last 60 minutes; below it one site cannot use up the day before a person looks
export const FACTOR = 8; // against a quiet hour of the same Worker
export const SHARE = 0.5; // of the requests that can run the Worker, the part the challenge would meet; less means no page visits
export const HOLD = 6; // hours a site stays gated at least, so the gate does not flap
export const CALM = 200; // challenges an hour; at or above it the crowd is still there
export const MAX_HOSTS = 4; // more sites at once is not a crawler on one site: a person has to look
export const ALL = "every-site.invalid"; // stands for all sites in the state; no real host can have this name
export const ALL_SHARE = 1 / 3; // of the account's last hour, the part that is page visits; less and the check cannot save the day
export const NAME = "GEL gate [keep]"; // [keep]: flisk-sh/secrets ADR-0029 turns off a rule that names /mcp without it
export const TITLE = "Cloudflare gate: the bot check is on for a site";

// Sites where a challenge breaks more than it saves: sign-in, and what other sites load in the background.
export const NEVER = ["login.flisk.si", "account.flisk.si", "analytics.flisk.si", "mcp.flisk.sh"];

// Pages that stay open while their site is gated, by the owner's choice (Dec 25): the videos home page and its hand-picked films.
// `meets` still counts them as page visits, so a crowd there can open the gate for the rest of the site.
export const OPEN = [{ host: "videos.flisk.si", pages: ["/"], prefixes: ["/watch/vimeo/"] }];

// Without the slash: a quoted /mcp path is how the worker-request-budget guard knows a Worker that serves a connector.
const PATHS = ["robots.txt", "sitemap.xml", "llms.txt", "mcp", "favicon.ico", "install", "install/jekyll"].map((p) => `/${p}`);
const PREFIXES = ["/mcp/", "/mcp-lists/", "/.well-known/", "/api/", "/v1/", "/ledger", "/badge", "/auth/", "/oauth", "/cdn-cgi/"];
// .sh and .ps1: a terminal that installs Flisk cannot pass a check.
const FILES = [".sh", ".ps1", ".js", ".css", ".json", ".svg", ".png", ".jpg", ".webp", ".ico", ".woff2", ".xml", ".txt", ".md"];
const OWN = ["flisk", "cilytics", "gel-", "claude"]; // our own tools and Claude, lower case

/** Would the challenge meet this request? The same test as `expression`, as far as Cloudflare's analytics can tell. */
export function meets({ path = "/", userAgent = "", method = "GET" }) {
  const ua = userAgent.toLowerCase();
  return method === "GET" && !PATHS.includes(path) && !PREFIXES.some((p) => path.startsWith(p)) && !path.includes("webhook")
    && !FILES.some((f) => path.endsWith(f)) && !OWN.some((o) => ua.includes(o)) && !/googlebot|bingbot|applebot|duckduckbot/.test(ua);
}

/** Can this request run the Worker? A file or a cached answer cannot, and a scraper with a real browser loads many of those. */
const runs = ({ path = "/", cache = "" }) => cache !== "hit" && !path.startsWith("/mcp-lists/") && !path.startsWith("/cdn-cgi/") && !FILES.some((f) => path.endsWith(f));

/** `rows`: [{count, path, userAgent, method, cache}] of one site. Which part of what runs its Worker are page visits? */
export function pageVisits(rows) {
  let ran = 0, met = 0;
  for (const row of rows.filter(runs)) {
    ran += row.count;
    if (meets(row)) met += row.count;
  }
  return { ran, met, share: ran ? met / ran : 0 };
}

const HOST = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/;

/** The rule's expression for these sites. With none it matches nothing. With `ALL` it covers the zone, except NEVER and `skip`. */
export function expression(hosts, skip = []) {
  const all = hosts.includes(ALL);
  const bad = hosts.find((h) => !HOST.test(h));
  if (bad !== undefined) throw new Error(`not a host name: ${JSON.stringify(bad)}`);
  const q = (list) => list.map((x) => `"${x}"`).join(" ");
  return [
    all ? `not http.host in {${q([...new Set([...NEVER, ...skip.filter((h) => HOST.test(h))])])}}` : `http.host in {${q(hosts.length ? hosts : ["gel-gate.invalid"])}}`,
    `http.request.method eq "GET"`,
    `not cf.client.bot`, // search engines Cloudflare has verified
    `not ip.src.asnum in {399358 36459}`, // Anthropic, GitHub
    `cf.worker.upstream_zone eq ""`, // our Workers calling each other
    `not http.request.uri.path in {${q(PATHS)}}`,
    ...PREFIXES.map((p) => `not starts_with(http.request.uri.path, "${p}")`),
    `not http.request.uri.path contains "webhook"`,
    ...FILES.map((f) => `not ends_with(http.request.uri.path, "${f}")`),
    ...OPEN.filter((o) => all || hosts.includes(o.host)).map((o) => `not (http.host eq "${o.host}" and (${[
      `http.request.uri.path in {${q(o.pages)}}`, ...o.prefixes.map((p) => `starts_with(http.request.uri.path, "${p}")`)].join(" or ")}))`),
    ...OWN.map((o) => `not lower(http.user_agent) contains "${o}"`),
  ].map((c) => `(${c})`).join(" and ");
}

/** What is gated now, kept in the rule's own description: {host: Date}. */
export function gated(description = "") {
  const out = {};
  for (const word of description.split(" ")) {
    const [host, at] = word.split("=");
    if (HOST.test(host) && /^\d{4}-\d\d-\d\dT\d\d:\d\dZ$/.test(at ?? "")) out[host] = new Date(at.replace("Z", ":00Z"));
  }
  return out;
}

export const describe = (state) =>
  [NAME, ...Object.entries(state).map(([h, at]) => `${h}=${at.toISOString().slice(0, 16)}Z`)].join(" ");

/** The Workers whose last 60 minutes are far above their quiet hour. `before` is {script: [requests per day]}. */
export function jumped(lastHour, before) {
  return Object.entries(lastHour)
    .map(([script, requests]) => ({ script, requests, quiet: Math.round(quiet(before[script] ?? []) / 24) }))
    .filter((w) => w.requests >= FLOOR && w.requests >= FACTOR * w.quiet)
    .sort((a, b) => b.requests - a.requests);
}

/**
 * The next state. `suspects`: [{host, requests, share}] of Workers that jumped; `state`: {host: Date} gated now; `challenged`:
 * {host: challenges in the last hour}, null when it could not be read, and then nothing is taken off.
 */
export function decide({ suspects = [], state = {}, challenged = {}, skip = [], now = new Date() }) {
  const next = {};
  const closed = [];
  for (const [host, at] of Object.entries(state)) {
    const calm = challenged !== null && (challenged[host] ?? 0) < CALM;
    const held = now - at >= HOLD * 3_600_000;
    if (skip.includes(host) || (held && calm && !suspects.some((s) => s.host === host))) closed.push(host);
    else next[host] = at;
  }
  const opened = [];
  const left = [];
  for (const s of suspects) {
    if (next[s.host]) continue;
    if (NEVER.includes(s.host) || skip.includes(s.host)) left.push({ ...s, why: "this site is never gated" });
    else if (!(s.requests >= FLOOR)) left.push({ ...s, why: `fewer than ${FLOOR} came through this address, so the jump is somewhere else` });
    else if (!(s.share >= SHARE)) left.push({ ...s, why: "most of it is not page visits, so the check would not meet it" });
    else if (Object.keys(next).length >= MAX_HOSTS) left.push({ ...s, why: `${MAX_HOSTS} sites are gated already` });
    else { next[s.host] = now; opened.push(s); }
  }
  return { next, opened, closed, left };
}

/**
 * Is a crowd that is spread over many sites using up the day? `used`: the account's requests today, `hours`: per full UTC hour today,
 * `lastHour`: the last 60 minutes. Requests of sites that are gated by themselves (`gatedVisits`) are about to stop, so they do not count.
 * Both the last hour and the average of the last three full hours must lead past the limit: one busy hour is not enough.
 */
export function heading({ used, hours = [], lastHour, gatedVisits = 0, now = new Date() }) {
  const last = hours.slice(-3);
  if (!last.length) return used; // the first hour of a day says nothing yet
  const left = 24 - (now.getUTCHours() + now.getUTCMinutes() / 60);
  const rate = Math.min(lastHour - gatedVisits, last.reduce((a, b) => a + b, 0) / last.length);
  return Math.round(used + Math.max(0, rate) * left);
}

/**
 * The check on every site: since when, or null. `end`: from `heading`, `visits`: page visits of the last hour that no gate meets
 * yet, `lastHour`: what is left of the account's last hour without the gated sites. It stays HOLD hours, then goes once the day no
 * longer ends near the limit. The count starts again at midnight UTC, so a new day soon ends it.
 */
export function decideAll({ end, visits = 0, lastHour = 0, since = null, off = false, now = new Date() }) {
  if (off) return null;
  if (since) return now - since >= HOLD * 3_600_000 && end < TOTAL_ALARM ? null : since;
  return end >= LIMIT && lastHour > 0 && visits / lastHour >= ALL_SHARE ? now : null;
}

const n = (x) => x.toLocaleString("en-US");

/** The issue text while a site is gated. `name` turns a host into what may be shown in public. */
export function body(state, challenged, name) {
  const all = ALL in state;
  const total = challenged && Object.values(challenged).reduce((a, b) => a + b, 0);
  return `GEL turned on Cloudflare's bot check for ${all ? "every site, because page visits on many sites together were using up the day's free Workers requests" : "a site whose traffic jumped"}. Visitors may see a short check once; Claude, search engines, sign-in, APIs and files are not checked.

| Site | On since | Checks in the last hour |
| --- | --- | --- |
${Object.entries(state).map(([h, at]) => `| ${h === ALL ? "every site" : name(h)} | ${at.toISOString().slice(0, 16).replace("T", " ")} UTC | ${challenged ? n(h === ALL ? total : challenged[h] ?? 0) : "not read"} |`).join("\n")}

It goes off by itself after ${HOLD} hours, once there are fewer than ${CALM} checks an hour${all ? ` (for every site: once the day is heading for fewer than ${n(TOTAL_ALARM)} requests). To stop only the check on every site, set the repository variable \`GEL_GATE_ALL\` to \`off\`` : ""}. To keep a site out of the gate, add its host name to the repository variable \`GEL_GATE_SKIP\`; to stop the gate, set \`GEL_GATE\` to \`off\`. Both work on the next run and take the check off ([ADR 0063](https://github.com/flisk-sh/gel/blob/main/docs/adr/0063-the-gate-challenges-a-site-whose-traffic-jumps.md)).

If the site needs it often, repair the cause: [ADR 0019](https://github.com/flisk-sh/gel/blob/main/docs/adr/0019-the-account-stays-under-the-workers-limit.md) has the order of fixes.
`;
}
