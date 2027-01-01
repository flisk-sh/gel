#!/usr/bin/env node
// Hourly: reads the account's Workers requests (today, and the seven days before) and the connector lists, and keeps one
// issue in --home (default flisk-sh/gel) while something is off. A second issue is for the rows that Durable Objects read and write, and the requests to them. Rules in lib/quota-watch.mjs. Dry run unless --apply.
// Needs CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_ANALYTICS_TOKEN (Account Analytics: Read) and GH_TOKEN (issues: write).
import { execFileSync } from "node:child_process";
import { judge, body, notice, perHourNow, judgeRows, rowsBody, namesOf, withNames, LISTS, ROWS_TITLE, TITLE } from "../lib/quota-watch.mjs";
import { findIssue, raise, resolve } from "../lib/stuck.mjs";

if (["1", "true", "on", "yes"].includes(String(process.env.GEL_PAUSE ?? "").toLowerCase())) { console.log("GEL_PAUSE is set: nothing to do"); process.exit(0); }
const argv = process.argv.slice(2);
const apply = argv.includes("--apply");
const home = argv.includes("--home") ? argv[argv.indexOf("--home") + 1] : "flisk-sh/gel";
const { CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_ANALYTICS_TOKEN: token } = process.env;
if (!account || !token) { console.error("CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_ANALYTICS_TOKEN are required"); process.exit(1); }

const gh = (a) => execFileSync("gh", a, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }); // NOSONAR S4036: the runner's gh, like every GEL workflow
const DAY = 86_400_000;
const now = new Date();
const midnight = new Date(now.toISOString().slice(0, 10));
const thisHour = new Date(Math.floor(now / 3_600_000) * 3_600_000);

async function ask(query, variables) {
  const res = await fetch("https://api.cloudflare.com/client/v4/graphql", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
    body: JSON.stringify({ query, variables: { a: account, ...variables } }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`Cloudflare answered ${res.status}`);
  const json = await res.json();
  if (json.errors?.length) throw new Error(json.errors.map((e) => e.message).join("; "));
  const out = json.data?.viewer?.accounts?.[0];
  if (!Array.isArray(out?.r)) throw new Error("Cloudflare returned no analytics for this account");
  return out;
}
const rows = async (from, to, dims) => (await ask(`query($a:String!,$from:Time!,$to:Time!){viewer{accounts(filter:{accountTag:$a}){r:workersInvocationsAdaptive(limit:5000,filter:{datetime_geq:$from,datetime_lt:$to}){sum{requests} dimensions{${dims}}}}}}`, { from: from.toISOString(), to: to.toISOString() })).r;
/** Rows read and written, and requests, today per Durable Object class. Only the list of its requests knows which Worker a class belongs to. */
async function storage() {
  const { r, s } = await ask("query($a:String!,$d:Date!){viewer{accounts(filter:{accountTag:$a}){r:durableObjectsPeriodicGroups(limit:1000,filter:{date:$d}){sum{rowsRead rowsWritten} dimensions{namespaceId}} s:durableObjectsInvocationsAdaptiveGroups(limit:1000,filter:{date:$d}){sum{requests} dimensions{namespaceId scriptName}}}}}", { d: midnight.toISOString().slice(0, 10) });
  const script = new Map(s.map((x) => [x.dimensions.namespaceId, x.dimensions.scriptName]));
  return [
    ...r.map((x) => ({ script: script.get(x.dimensions.namespaceId) ?? "unknown", read: x.sum.rowsRead, written: x.sum.rowsWritten })),
    ...s.map((x) => ({ script: x.dimensions.scriptName, requests: x.sum.requests })),
  ];
}

const answers = async (url) => {
  for (let i = 0; i < 2; i++) {
    try { if ((await fetch(url, { signal: AbortSignal.timeout(15_000) })).status === 200) return true; } catch { /* tried once more */ }
  }
  return false;
};

const today = {};
for (const r of await rows(midnight, now, "scriptName")) today[r.dimensions.scriptName] = (today[r.dimensions.scriptName] ?? 0) + r.sum.requests;
const before = {};
const days = Array.from({ length: 7 }, (_, i) => new Date(midnight - (i + 1) * DAY));
for (const [i, d] of days.entries())
  for (const r of await rows(d, new Date(+d + DAY), "scriptName")) (before[r.dimensions.scriptName] ??= Array(7).fill(0))[i] += r.sum.requests;
const perHour = {};
if (thisHour > midnight) for (const r of await rows(midnight, thisHour, "datetimeHour")) perHour[r.dimensions.datetimeHour] = (perHour[r.dimensions.datetimeHour] ?? 0) + r.sum.requests;
const hours = Object.keys(perHour).sort((a, b) => a.localeCompare(b)).map((h) => perHour[h]);
const ok = await Promise.all(LISTS.map(answers));
const missing = LISTS.filter((_, i) => !ok[i]);

const RECENT = 3; // hours, also across midnight
const recentFrom = new Date(thisHour - RECENT * 3_600_000);
const recent = {};
for (const r of await rows(recentFrom, thisHour, "scriptName")) recent[r.dimensions.scriptName] = (recent[r.dimensions.scriptName] ?? 0) + r.sum.requests;
const pace = perHourNow(recent, RECENT);

const v = judge({ today, before, hours, missing, now });
const top = Object.entries(today).sort((a, b) => b[1] - a[1]).slice(0, 8);

// The issue and the log are public. A Worker is named only when a public repository's Wrangler config names it; GitHub's
// search with the workflow's own token sees public repositories only. GitHub allows few code searches a minute, so one that
// fails waits and is tried again, for at most three minutes over all names, because the alarm has to go out before the job's ten
// minutes end. A name that still has no answer stays hidden.
const shown = new Map();
const name = (script) => shown.get(script) ?? "a private Worker";
// The names an earlier run found are kept in a hidden comment of the open issue, so a run that GitHub refuses hides none of them.
for (const title of [TITLE, ROWS_TITLE]) {
  const open = findIssue(gh, home, title);
  if (!open) continue;
  const text = gh(["issue", "view", String(open.number), "-R", home, "--json", "body", "--jq", ".body"]);
  for (const [script, found] of Object.entries(namesOf(text))) shown.set(script, found);
}
const giveUp = Date.now() + 180_000;
const missed = new Set();
const sayMissed = () => {
  if (!missed.size) return;
  console.log(`GitHub did not say which repository owns ${[...missed].join(", ")} (ten code searches a minute): a name known before is kept, the rest stays "a private Worker"`);
  missed.clear();
};
const learn = async (script) => {
  if (shown.has(script)) return;
  for (let i = 0; i < 3; i++) {
    try {
      const found = JSON.parse(gh(["api", "-X", "GET", "search/code", "-f", `q=org:flisk-sh "${script}" filename:wrangler`])).total_count > 0;
      shown.set(script, found ? script : "a private Worker");
      return;
    } catch {
      if (i === 2 || Date.now() + 30_000 > giveUp) { missed.add(script); return; }
      await new Promise((r) => setTimeout(r, 30_000));
    }
  }
};

console.log(`${v.used} requests today, heading for ${v.end}; ${v.jumps.length} Worker(s) jumped; ${missing.length} list(s) missing`);
if (v.alarm) {
  for (const script of new Set([...v.jumps.map((w) => w.script), ...top.map(([w]) => w), ...pace.slice(0, 12).map(([w]) => w)])) await learn(script);
  sayMissed();
  const text = withNames(body(v, top, name, now, pace.slice(0, 12)), Object.fromEntries(shown));
  console.log(text);
  const issue = apply ? raise(gh, home, TITLE, text) : null;
  if (issue) console.log(issue);
  // What was said today is read from all comments since midnight: the alarm can close and open again as a new issue on the same day.
  const said = gh(["api", "--paginate", `repos/${home}/issues/comments?since=${midnight.toISOString()}&per_page=100`, "--jq", ".[].body | @json"]).split("\n").filter(Boolean).map((l) => JSON.parse(l));
  const tell = notice(v, hours, now, said);
  if (tell) console.log(issue ? gh(["issue", "comment", issue, "--body", tell]).trim() : `would comment:\n${tell}`);
} else if (apply && resolve(gh, home, TITLE, `Back to normal: ${v.used} requests today, heading for ${v.end}.`)) console.log("alarm closed");

// after the requests, so that a failure here cannot hold back that alarm
const w = judgeRows(await storage(), now);
console.log(w.all.map((c) => `${c.used} ${c.what === "requests" ? "requests to Durable Objects" : `rows ${c.what}`} today, heading for ${c.end}`).join("; "));
// who asks the objects, on every run: when they run out, every app fails at once and none of the errors says who did it
const askers = w.all.find((c) => c.what === "requests").top;
for (const [script] of askers) await learn(script);
sayMissed();
console.log(`requests to Durable Objects by Worker: ${askers.map(([s, x]) => `${name(s)} ${x}`).join(", ") || "none"}`);
if (w.close.length) {
  for (const script of new Set(w.close.flatMap((c) => c.top.map(([s]) => s)))) await learn(script);
  sayMissed();
  const text = withNames(rowsBody(w, name, now), Object.fromEntries(shown));
  console.log(text);
  if (apply) console.log(raise(gh, home, ROWS_TITLE, text));
} else if (apply && resolve(gh, home, ROWS_TITLE, "Back to normal.")) console.log("storage alarm closed");
