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

export function report(rows) {
  const missed = rows.filter((r) => !r.caught.length);
  const byRule = new Map();
  for (const r of missed) {
    const k = `${r.tool} ${r.rule}`;
    const e = byRule.get(k) ?? { k, desc: r.desc, n: 0, ex: r.url };
    e.n++; byRule.set(k, e);
  }
  const top = [...byRule.values()].sort((a, b) => b.n - a.n);
  return `GEL catches ${rows.length - missed.length} of ${rows.length} open SonarCloud security issues in ${ORG}. Misses, by rule:\n\n| alerts | rule | what | example |\n|---|---|---|---|\n${top.map((e) => `| ${e.n} | ${e.k} | ${String(e.desc ?? "").replace(/\|/g, "/")} | [alert](${e.ex}) |`).join("\n")}\n\nWritten weekly by \`scripts/sonar-parity.mjs\`. Data-flow (taint) rules cannot be matched line by line; SonarCloud keeps checking those.`;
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
  for (const i of await sonarIssues()) {
    const key = `${i.repo}:${i.path}`;
    if (!revs.has(i.repo)) revs.set(i.repo, await analysedRevision(i.repo));
    if (!cache.has(key)) {
      try { cache.set(key, Buffer.from(JSON.parse(gh(["api", contentsPath(i.repo, i.path, revs.get(i.repo))])).content, "base64").toString("utf8")); } catch { cache.set(key, null); }
    }
    const text = cache.get(key);
    if (text == null) continue;
    rows.push({ tool: "SonarCloud", rule: i.rule, desc: i.desc, url: i.url, caught: caughtBy(guards, i.path, i.line, text) });
  }
  // no readable file at all is a broken run, not "nothing missed"
  if (!rows.length) throw new Error("no SonarCloud issue with a readable file");
  const body = report(rows);
  console.log(body);
  if (process.argv.includes("--issue")) {
    const home = (args) => execFileSync(process.env.GH_BIN || "gh", args, { encoding: "utf8", env: { ...process.env, GH_TOKEN: process.env.ISSUES_TOKEN || process.env.GH_TOKEN } });
    console.log(raise(home, `${ORG}/gel`, TITLE, body.slice(0, 60000)));
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
