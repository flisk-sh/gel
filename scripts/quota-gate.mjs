#!/usr/bin/env node
// Every 15 minutes: when one Worker's traffic jumps, turn on Cloudflare's bot check for its site, and take it off again when the
// crowd is gone. Rules in lib/quota-gate.mjs, decision in docs/adr/0063. It writes one firewall rule per zone, its own ("GEL
// gate"), and reads the others only to find it. Dry run unless --apply.
// Needs CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_GATE_TOKEN (flisk-sh/secrets, target gel-firewall-gate) and GH_TOKEN (issues: write).
import { execFileSync } from "node:child_process";
import { NAME, NEVER, TITLE, body, decide, describe, expression, gated, jumped, meets } from "../lib/quota-gate.mjs";
import { raise, resolve } from "../lib/stuck.mjs";

if (["1", "true", "on", "yes"].includes(String(process.env.GEL_PAUSE ?? "").toLowerCase())) { console.log("GEL_PAUSE is set: nothing to do"); process.exit(0); }
const apply = process.argv.includes("--apply");
const home = "flisk-sh/gel";
const off = String(process.env.GEL_GATE ?? "").toLowerCase() === "off";
const skip = String(process.env.GEL_GATE_SKIP ?? "").split(/[\s,]+/).filter(Boolean);
const { CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_GATE_TOKEN: token } = process.env;
if (!account || !token) { console.error("CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_GATE_TOKEN are required"); process.exit(1); }

const API = "https://api.cloudflare.com/client/v4";
const PHASE = "http_request_firewall_custom";
const ZONES = ["flisk.si", "flisk.sh"];
const DAY = 86_400_000;
const now = new Date();
const hourAgo = new Date(now - 3_600_000);
const midnight = new Date(now.toISOString().slice(0, 10));
const gh = (a) => execFileSync("gh", a, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }); // NOSONAR S4036: the runner's gh, like every GEL workflow

async function cf(path, { method = "GET", send } = {}) {
  const res = await fetch(API + path, {
    method,
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: send && JSON.stringify(send),
    signal: AbortSignal.timeout(30_000),
  });
  const json = await res.json().catch(() => ({}));
  // The path can hold ids, and this log is public: say which kind of call failed, and Cloudflare's own words.
  if (!res.ok || json.success === false) throw new Error(`Cloudflare answered ${res.status} to ${method} ${path.replace(/[0-9a-f]{32}/g, "*").split("?")[0]}: ${(json.errors ?? []).map((e) => e.message).join("; ")}`);
  return json.result;
}
async function graph(query, variables) {
  const res = await fetch(`${API}/graphql`, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify({ query, variables }), signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`Cloudflare analytics answered ${res.status}`);
  const json = await res.json();
  if (json.errors?.length) throw new Error(json.errors.map((e) => e.message).join("; "));
  return json.data.viewer;
}
async function perWorker(from, to) {
  const v = await graph(`query($a:String!,$f:Time!,$t:Time!){viewer{accounts(filter:{accountTag:$a}){r:workersInvocationsAdaptive(limit:5000,filter:{datetime_geq:$f,datetime_lt:$t}){sum{requests} dimensions{scriptName}}}}}`, { a: account, f: from.toISOString(), t: to.toISOString() });
  if (!Array.isArray(v.accounts?.[0]?.r)) throw new Error("Cloudflare returned no Workers analytics for this account");
  const out = {};
  for (const r of v.accounts[0].r) out[r.dimensions.scriptName] = (out[r.dimensions.scriptName] ?? 0) + r.sum.requests;
  return out;
}

/** The gate's rule in each zone, with the sites it holds now. */
const zones = [];
for (const name of ZONES) {
  const [zone] = await cf(`/zones?name=${name}`);
  if (!zone) throw new Error(`the token cannot see the zone ${name}`);
  const ruleset = await cf(`/zones/${zone.id}/rulesets/phases/${PHASE}/entrypoint`);
  const rule = (ruleset.rules ?? []).find((r) => (r.description ?? "").startsWith(NAME));
  zones.push({ name, id: zone.id, ruleset: ruleset.id, rule, state: rule?.enabled ? gated(rule.description) : {} });
}
const state = Object.assign({}, ...zones.map((z) => z.state));
const zoneOf = (host) => zones.find((z) => host === z.name || host.endsWith(`.${z.name}`));

const lastHour = await perWorker(hourAgo, now);
const before = {};
for (let i = 1; i <= 7; i++) {
  const from = new Date(midnight - i * DAY);
  for (const [s, r] of Object.entries(await perWorker(from, new Date(+from + DAY)))) (before[s] ??= Array(7).fill(0))[i - 1] = r;
}

// Which sites a Worker serves, and which part of their traffic the check would meet.
const jumps = off ? [] : jumped(lastHour, before);
const suspects = [];
const script = {}; // host -> Worker
const domains = await cf(`/accounts/${account}/workers/domains`);
const routes = (await Promise.all(zones.map((z) => cf(`/zones/${z.id}/workers/routes`)))).flat();
const hostsOf = (worker) => [...new Set([
  ...domains.filter((d) => d.service === worker).map((d) => d.hostname),
  ...routes.filter((r) => r.script === worker).map((r) => r.pattern.replace(/^https?:\/\//, "").split("/")[0]),
])].filter((h) => !h.includes("*") && zoneOf(h));
for (const d of domains) script[d.hostname] = d.service;
for (const w of jumps) {
  const seen = [];
  for (const host of hostsOf(w.script)) {
    script[host] = w.script;
    const v = await graph(`query($z:String!,$f:Time!,$t:Time!,$h:String!){viewer{zones(filter:{zoneTag:$z}){r:httpRequestsAdaptiveGroups(limit:5000,orderBy:[count_DESC],filter:{datetime_geq:$f,datetime_lt:$t,requestSource:"eyeball",clientRequestHTTPHost:$h,edgeResponseStatus_neq:403}){count dimensions{clientRequestPath userAgent clientRequestHTTPMethodName}}}}}`, { z: zoneOf(host).id, f: hourAgo.toISOString(), t: now.toISOString(), h: host });
    let all = 0, met = 0;
    for (const { count, dimensions: d } of v.zones[0].r) {
      all += count;
      if (meets({ path: d.clientRequestPath, userAgent: d.userAgent, method: d.clientRequestHTTPMethodName })) met += count;
    }
    if (all) seen.push({ host, requests: all, met, share: met / all });
  }
  // One Worker can serve several sites: only the busiest one is where the crowd is.
  const [busiest] = seen.sort((a, b) => b.met - a.met);
  if (busiest) suspects.push(busiest);
}

let challenged = {};
try {
  for (const z of zones.filter((x) => Object.keys(x.state).length)) {
    const v = await graph(`query($z:String!,$f:Time!,$t:Time!,$r:String!){viewer{zones(filter:{zoneTag:$z}){r:firewallEventsAdaptive(limit:5000,orderBy:[datetime_DESC],filter:{datetime_geq:$f,datetime_leq:$t,ruleId:$r,action:"managed_challenge"}){clientRequestHTTPHost}}}}`, { z: z.id, f: hourAgo.toISOString(), t: now.toISOString(), r: z.rule.id });
    for (const e of v.zones[0].r) challenged[e.clientRequestHTTPHost] = (challenged[e.clientRequestHTTPHost] ?? 0) + 1;
  }
} catch (e) { challenged = null; console.log(`the checks could not be counted, so nothing is taken off: ${e.message}`); }

const d = decide({ suspects, state, challenged, skip: off ? Object.keys(state) : skip, now });

// The issue and this log are public: a site is named only when a public repository's Wrangler config names its Worker.
const names = new Map();
const name = (host) => {
  if (!names.has(host)) {
    let shown = false;
    try { shown = JSON.parse(gh(["api", "-X", "GET", "search/code", "-f", `q=org:flisk-sh "${script[host]}" filename:wrangler`])).total_count > 0; } catch { /* stays hidden */ }
    names.set(host, shown && script[host] ? host : "a private site");
  }
  return names.get(host);
};
console.log(`${jumps.length} Worker(s) jumped, ${Object.keys(state).length} site(s) gated before, ${Object.keys(d.next).length} after`);
for (const s of d.opened) console.log(`on: ${name(s.host)}, ${s.requests} requests in the last hour, ${Math.round(s.share * 100)}% page visits`);
for (const h of d.closed) console.log(`off: ${name(h)}`);
for (const s of d.left) console.log(`left alone: ${name(s.host)}, ${s.requests} requests in the last hour: ${s.why}`);

for (const z of zones) {
  const mine = Object.fromEntries(Object.entries(d.next).filter(([h]) => zoneOf(h) === z));
  const send = { action: "managed_challenge", expression: expression(Object.keys(mine).sort((a, b) => a.localeCompare(b))), description: describe(mine), enabled: Object.keys(mine).length > 0 };
  if (z.rule && z.rule.expression === send.expression && z.rule.description === send.description && z.rule.enabled === send.enabled) continue;
  if (!apply) { console.log(`would ${z.rule ? "change" : "add"} the gate rule of ${z.name}`); continue; }
  // The rule is there from the first run on, switched off, so a full rule list shows on a quiet day and not during an attack.
  if (z.rule) await cf(`/zones/${z.id}/rulesets/${z.ruleset}/rules/${z.rule.id}`, { method: "PATCH", send });
  else await cf(`/zones/${z.id}/rulesets/${z.ruleset}/rules`, { method: "POST", send });
  console.log(`${z.rule ? "changed" : "added"} the gate rule of ${z.name}`);
}

if (apply) {
  if (Object.keys(d.next).length) {
    const issue = raise(gh, home, TITLE, body(d.next, challenged, name));
    console.log(issue);
    // An edited issue sends no notification, so a site that is newly gated gets one comment (ADR 0062).
    if (d.opened.length) gh(["issue", "comment", issue, "--body", `@odykyi: the bot check is on for ${d.opened.map((s) => `${name(s.host)} (${s.requests.toLocaleString("en-US")} requests in the last hour)`).join(", ")}. It goes off by itself. Nothing to do unless visitors complain.`]);
  } else if (resolve(gh, home, TITLE, "The crowd is gone and the bot check is off.")) console.log("issue closed");
}
if (NEVER.some((h) => d.next[h])) throw new Error("a site that is never gated was gated");
