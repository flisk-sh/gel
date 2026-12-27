// Which open SonarCloud security issues in the org does GEL miss? For every open issue, fetch the file, run
// every guard on it (at the commit SonarCloud analysed), and count it caught when a guard reports that file within 2 lines. The misses are grouped by rule
// into one issue in flisk-sh/gel, updated each week, so a new Sonar rule GEL does not cover is seen without anyone
// comparing by hand.
//
//   node scripts/sonar-parity.mjs [--issue]      needs GH_TOKEN that can read the repos' files
import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { raise } from "../lib/stuck.mjs";

const ORG = "flisk-sh";
export const TITLE = "GEL misses these SonarCloud rules";

export async function loadGuards(root) {
  const out = [];
  for (const name of readdirSync(join(root, "guards"))) {
    const m = await import(pathToFileURL(join(root, "guards", name, "index.mjs")).href);
    if (m.hitsFor || m.run) out.push({ name, m });
  }
  return out;
}

export function caughtBy(guards, path, line, text) {
  const hits = [];
  for (const { name, m } of guards) {
    let found = [];
    try { found = (m.hitsFor ? m.hitsFor(path, text) : m.run({ files: [path], read: (f) => (f === path ? text : null), cfg: {} })?.findings) ?? []; } catch { continue; }
    if (found.some((h) => h.file === path && Math.abs((h.line ?? -99) - line) <= 2)) hits.push(name);
  }
  return hits;
}

// A rule from one of SonarCloud's data-flow engines (jssecurity:S5145, tssecurity:S8707) follows a value from input to use. GEL
// leaves those to SonarCloud (ADR 0003), so they are counted apart from the rules a guard could match.
const isDataFlow = (rule) => /^\w+security:/.test(rule);

export function report(rows, unread = 0) {
  const missed = rows.filter((r) => !r.caught.length);
  const byRule = new Map();
  for (const r of missed) {
    const k = `${r.tool} ${r.rule}`;
    const e = byRule.get(k) ?? { k, desc: r.desc, n: 0, ex: r.url, flow: isDataFlow(r.rule) };
    e.n++; byRule.set(k, e);
  }
  const top = [...byRule.values()].sort((a, b) => b.n - a.n);
  const table = (list) => `| alerts | rule | what | example |\n|---|---|---|---|\n${list.map((e) => `| ${e.n} | ${e.k} | ${String(e.desc ?? "").replace(/\|/g, "/")} | [alert](${e.ex}) |`).join("\n")}`;
  const sum = (list) => list.reduce((n, e) => n + e.n, 0);
  const could = top.filter((e) => !e.flow), flow = top.filter((e) => e.flow);
  return [
    `GEL catches ${rows.length - missed.length} of ${rows.length} open SonarCloud security issues in ${ORG}.${unread ? ` ${unread} more are in files that can't be read any more (a repository that is private or gone, or a file that moved) and are not counted.` : ""}`,
    `## A guard could match these (${sum(could)})`, could.length ? table(could) : "None.",
    `## Left to SonarCloud (${sum(flow)})`, "These rules follow a value from input to use, which a guard does not do ([ADR 0003](https://github.com/flisk-sh/gel/blob/main/docs/adr/0003-guards-match-lines-not-data-flow.md)).", ...(flow.length ? [table(flow)] : []),
    "Written weekly by `scripts/sonar-parity.mjs`.",
  ].join("\n\n");
}

// SonarCloud's API answers without a token for public projects; a project key is `<org>_<repo>`.
export async function sonarIssues(fetchFn = fetch) {
  const out = [];
  // the API serves at most 10,000 results
  for (let p = 1; p <= 20; p++) {
    const res = await fetchFn(`https://sonarcloud.io/api/issues/search?organization=${ORG}&resolved=false&impactSoftwareQualities=SECURITY&ps=500&p=${p}`, { signal: AbortSignal.timeout(60_000) });
    if (!res.ok) throw new Error(`SonarCloud answered ${res.status}`);
    const body = await res.json();
    for (const i of body.issues ?? []) {
      const at = i.component.indexOf(":");
      out.push({ repo: i.component.slice(0, at).replace(`${ORG}_`, ""), path: i.component.slice(at + 1), line: i.line ?? 1, rule: i.rule, desc: i.message, url: `https://sonarcloud.io/project/issues?id=${i.component.slice(0, at)}&open=${i.key}` });
    }
    if (p * 500 >= body.total) break;
  }
  return out;
}

// SonarCloud's line numbers are from the commit it last analysed, which can be weeks behind the default branch, so the
// file is read at that commit: HEAD would put the alert next to unrelated code and count it missed. Null when unknown.
export async function analysedRevision(repo, fetchFn = fetch) {
  try {
    const res = await fetchFn(`https://sonarcloud.io/api/project_analyses/search?project=${ORG}_${repo}&ps=1`, { signal: AbortSignal.timeout(60_000) });
    if (!res.ok) return null;
    return (await res.json()).analyses?.[0]?.revision ?? null;
  } catch { return null; }
}

export const contentsPath = (repo, path, rev) => `repos/${ORG}/${repo}/contents/${encodeURI(path)}${rev ? `?ref=${rev}` : ""}`;

async function main() {
  const gh = (args) => execFileSync(process.env.GH_BIN || "gh", args, { encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "pipe"] });
  const guards = await loadGuards(dirname(dirname(fileURLToPath(import.meta.url))));
  const cache = new Map();
  const revs = new Map();
  const rows = [];
  let unread = 0;
  for (const i of await sonarIssues()) {
    const key = `${i.repo}:${i.path}`;
    if (!revs.has(i.repo)) revs.set(i.repo, await analysedRevision(i.repo));
    if (!cache.has(key)) {
      try { cache.set(key, Buffer.from(JSON.parse(gh(["api", contentsPath(i.repo, i.path, revs.get(i.repo))])).content, "base64").toString("utf8")); } catch { cache.set(key, null); }
    }
    const text = cache.get(key);
    if (text == null) { unread++; continue; }
    rows.push({ tool: "SonarCloud", rule: i.rule, desc: i.desc, url: i.url, caught: caughtBy(guards, i.path, i.line, text) });
  }
  // no readable file at all is a broken run, not "nothing missed"
  if (!rows.length) throw new Error("no SonarCloud issue with a readable file");
  const body = report(rows, unread);
  console.log(body);
  if (process.argv.includes("--issue")) {
    const home = (args) => execFileSync(process.env.GH_BIN || "gh", args, { encoding: "utf8", env: { ...process.env, GH_TOKEN: process.env.ISSUES_TOKEN || process.env.GH_TOKEN } });
    console.log(raise(home, `${ORG}/gel`, TITLE, body.slice(0, 60000)));
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
