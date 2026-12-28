#!/usr/bin/env node
// Each week: why pull requests got stuck in every public repo, by CI step and by conflicting file (lib/pr-causes.mjs, ADR 0028).
//   node scripts/pr-causes.mjs [--org flisk-sh] [--only repo,repo] [--days 14] [--max-runs 150] [--out .] [--issues] [--max-issues 3]
// Reads only, except with --issues: then one issue per clear cause in <org>/gel, updated each week and closed when it is gone.
import { execFile, execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { ghBin, orgGh } from "../lib/org-pr.mjs";
import { advice, conflictCauses, issueBody, issueTitle, markdown, MIN_PRS, QUIET_DAYS, stepCauses } from "../lib/pr-causes.mjs";
import { raise, resolve } from "../lib/stuck.mjs";

const argv = process.argv.slice(2);
const { opt, gh, firstLine, org } = orgGh(argv, () => Infinity);
const days = Number(opt("days") ?? 14), maxRuns = Number(opt("max-runs") ?? 150), at = new Date().toISOString();
const since = new Date(Date.parse(at) - days * 86_400_000).toISOString().slice(0, 10);
const only = opt("only")?.split(",");
const GIT = "/usr/bin/git"; // by absolute path, so nothing on PATH can stand in for it
const KEEP_CALLS = 2000;
const partial = [];
const run = promisify(execFile);
const api = async (path) => JSON.parse((await run(ghBin(), ["api", path], { maxBuffer: 1 << 26 })).stdout);
/** From the headers of a real call: /rate_limit can say 4,999 while every call is refused. */
const callsLeft = async (repo) => {
  const { stdout } = await run(ghBin(), ["api", "-i", `repos/${repo}`]).catch((e) => ({ stdout: String(e.stdout ?? "") }));
  return Number(stdout.match(/^x-ratelimit-remaining: *(\d+)/im)?.[1] ?? 0);
};
const seconds = (s) => Math.max(0, (Date.parse(s.completed_at) - Date.parse(s.started_at)) / 1000) || 0;

/** `fn` over `items`, eight at a time. */
async function pool(items, fn) {
  const out = [], next = items.entries();
  await Promise.all(Array.from({ length: 8 }, async () => { for (const [i, x] of next) out[i] = await fn(x); }));
  return out;
}

async function failedRuns(repo) {
  const list = [];
  for (let page = 1; list.length < maxRuns; page++) {
    const { workflow_runs: runs, total_count: n } = await api(`repos/${repo}/actions/runs?event=pull_request&status=failure&created=%3E%3D${since}&per_page=100&page=${page}`);
    list.push(...runs);
    if (n > maxRuns && page === 1) partial.push(`${repo}: the newest ${maxRuns} of ${n} failed runs`);
    if (runs.length < 100) break;
  }
  return pool(list.slice(0, maxRuns), async (r) => {
    const { jobs } = await api(`repos/${repo}/actions/runs/${r.id}/jobs?per_page=100`);
    return { pr: `${r.head_repository?.owner?.login ?? "?"}:${r.head_branch}`, at: r.run_started_at ?? r.created_at, failed: jobs.flatMap((j) => (j.steps ?? []).filter((s) => s.conclusion === "failure").map((s) => ({ job: j.name, step: s.name, jobStart: Date.parse(j.started_at), jobEnd: Date.parse(j.completed_at), seconds: seconds(s) }))) };
  });
}

/** The conflicting files of each open pull request, from a merge in a bare clone. Only where enough of them conflict to matter. */
function conflicts(repo) {
  const prs = JSON.parse(gh("pr", "list", "-R", repo, "--state", "open", "--limit", "200", "--json", "number,mergeable,baseRefName"));
  const stuck = prs.filter((p) => p.mergeable === "CONFLICTING");
  if (stuck.length < MIN_PRS) return [];
  const dir = mkdtempSync(join(tmpdir(), "pr-causes-"));
  const git = (...a) => execFileSync(GIT, ["-C", dir, ...a], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 26 });
  try {
    execFileSync(GIT, ["clone", "-q", "--bare", "--filter=blob:none", `https://github.com/${repo}.git`, dir], { stdio: "pipe" });
    return stuck.map(({ number, baseRefName }) => {
      git("fetch", "-q", "--filter=blob:none", "origin", `+refs/pull/${number}/head:refs/pr/${number}`);
      try { git("merge-tree", "--write-tree", "--name-only", "--no-messages", baseRefName, `refs/pr/${number}`); return { pr: number, files: [] }; }
      catch (e) { if (e.status !== 1) throw e; return { pr: number, files: String(e.stdout).trim().split("\n").slice(1) }; }
    });
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

const repos = JSON.parse(gh("repo", "list", org, "--limit", "400", "--no-archived", "--visibility", "public", "--json", "nameWithOwner,isFork,pushedAt"))
  .filter((r) => !r.isFork && r.pushedAt >= since && (!only || only.includes(r.nameWithOwner.split("/")[1]))).map((r) => r.nameWithOwner).sort();
const result = [];
const read = new Set(); // a repo that could not be read says nothing about its causes, so its issues stay open
for (const repo of repos) {
  // The merge job uses the same hourly API limit: stop while there is enough left for it
  const left = await callsLeft(repo);
  if (left < KEEP_CALLS + maxRuns) { partial.push(`${repo} and the ones after it: only ${left} API calls left this hour`); break; }
  try { result.push({ repo, steps: stepCauses(await failedRuns(repo)), conflicts: conflictCauses(conflicts(repo)) }); read.add(repo); }
  catch (e) { partial.push(`${repo}: ${firstLine(e)}`); }
}
result.sort((a, b) => advice(b, at).length - advice(a, at).length || (a.repo < b.repo ? -1 : 1));
const md = markdown(result, { at, days, partial });
writeFileSync(join(opt("out") ?? ".", "pr-causes.md"), md);
writeFileSync(join(opt("out") ?? ".", "pr-causes.json"), `${JSON.stringify({ at, days, repos: result, partial }, null, 2)}\n`);
console.log(md);

if (argv.includes("--issues")) {
  const home = `${org}/gel`;
  const env = { ...process.env, GH_TOKEN: process.env.ISSUES_TOKEN || process.env.GH_TOKEN };
  const issues = (a) => execFileSync(ghBin(), a, { encoding: "utf8", env, stdio: ["ignore", "pipe", "pipe"] });
  const wanted = new Set();
  const open = JSON.parse(issues(["issue", "list", "-R", home, "--state", "open", "--search", '"Repeated PR failure in" in:title', "--limit", "100", "--json", "title"]));
  const known = new Set(open.map((i) => i.title));
  let left = Number(opt("max-issues") ?? 3); // new ones per run, the most pull requests first: a flood is read by nobody
  for (const { repo, a } of result.flatMap((r) => advice(r, at).map((a) => ({ repo: r.repo, a }))).sort((x, y) => y.a.prs - x.a.prs)) {
    const title = issueTitle(repo, a);
    wanted.add(title);
    if (!known.has(title) && left-- <= 0) { console.log(`later ${title}`); continue; }
    console.log(`issue ${raise(issues, home, title, issueBody(a, { days, at }))}`);
  }
  for (const { title } of open) {
    const repo = title.match(/^Repeated PR failure in (\S+): /)?.[1];
    if (repo && read.has(repo) && !wanted.has(title) && resolve(issues, home, title, `Fewer than ${MIN_PRS} pull requests have this cause now, or it has not failed for ${QUIET_DAYS} days.`)) console.log(`closed ${title}`);
  }
}
