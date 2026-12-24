#!/usr/bin/env node
// Writes status.md and status.json: every GEL job, batched or not, and what it did (lib/status.mjs, docs/adr/0039).
//   node scripts/status.mjs [--org flisk-sh] [--days 7] [--out .]
// Reads only. .github/workflows/fix-report.yml publishes both files on the `fix-report` branch.
import { execFile } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";
import { CHANGES, WORKFLOWS } from "../lib/jobs.mjs";
import { changeRows, jobRows, markdown, runState } from "../lib/status.mjs";
import { BRANCH as BATCH } from "../lib/batch/plan.mjs";
import { findingsNow } from "../lib/fix-report.mjs";
import { FIXER_NAMES } from "../lib/fixers.mjs";
import { ghBin, orgGh } from "../lib/org-pr.mjs";
import { overdue, scheduled } from "../lib/schedule-watchdog.mjs";

const g = orgGh(process.argv.slice(2), () => Infinity);
const { opt, org, firstLine, notFound } = g;
const run = promisify(execFile);
// GitHub answers a busy moment with an HTML error page: try again before giving up
async function gh(...a) {
  for (let n = 1; ; n++) {
    try { return (await run(ghBin(), a, { encoding: "utf8", maxBuffer: 1 << 26 })).stdout; }
    catch (e) { if (n === 3 || notFound(e)) throw e; await new Promise((done) => setTimeout(done, n * 5000)); }
  }
}
/** Runs the jobs, six at a time, and keeps their order. */
async function all(jobs) {
  const out = [];
  let next = 0;
  await Promise.all(Array.from({ length: 6 }, async () => { while (next < jobs.length) { const i = next++; out[i] = await jobs[i](); } }));
  return out;
}
const days = Number(opt("days") ?? 7), at = new Date().toISOString(), home = `${org}/gel`;

// commits and mergeable are slow to read, so only where they are needed: GitHub answered a page of 100 with both with a timeout
const search = (q, extra = "", first = 100) => async () => {
  const query = `query($q:String!,$endCursor:String){search(query:$q,type:ISSUE,first:${first},after:$endCursor){issueCount pageInfo{hasNextPage endCursor} nodes{... on PullRequest{number url state headRefName createdAt mergedAt repository{name isPrivate} ${extra}}}}}`;
  const pages = (await gh("api", "graphql", "--paginate", "-f", `query=${query}`, "-f", `q=org:${org} is:pr ${q}`, "--jq", ".data.search | @json")).trim().split("\n").filter(Boolean).map((l) => JSON.parse(l));
  const nodes = pages.flatMap((p) => p.nodes);
  if (nodes.length < (pages[0]?.issueCount ?? 0)) throw new Error(`GitHub found ${pages[0].issueCount} for "${q}" and returned ${nodes.length}`);
  return nodes.map((n) => ({
    repo: n.repository.name, private: n.repository.isPrivate, number: n.number, url: n.url, head: n.headRefName, state: n.state, createdAt: n.createdAt, mergedAt: n.mergedAt,
    conflict: n.mergeable === "CONFLICTING", headlines: (n.commits?.nodes ?? []).map((c) => c.commit.messageHeadline),
  }));
};
const COMMITS = "commits(first:20){nodes{commit{messageHeadline}}}";
// an open pull request counts whatever its age: an old one is the one to look at
const searches = [search("is:open head:gel/", `mergeable ${COMMITS}`, 50)];
// one search per day: GitHub returns at most 1,000 results for one search
for (let i = 0; i <= days; i++) {
  const day = new Date(Date.parse(at) - i * 86_400_000).toISOString().slice(0, 10);
  searches.push(search(`is:closed head:gel/ -head:${BATCH} created:${day}`), search(`is:closed head:${BATCH} created:${day}`, COMMITS, 50));
}
const prs = (await all(searches)).flat();

const files = Object.keys(WORKFLOWS).filter((f) => WORKFLOWS[f].kind !== "called");
// A register entry without a file, or one GitHub does not know, is one red row, not the end of the page (#590). Any other error still stops it.
const missing = (file, why) => { console.error(`${file} is in lib/jobs.mjs, but ${why}: shown as never ran`); return [file, runState([])]; };
async function workflowRow(file) {
  let text;
  try { text = readFileSync(join(import.meta.dirname, "..", ".github/workflows", file), "utf8"); }
  catch (e) { if (e.code !== "ENOENT") throw e; return missing(file, "it has no file in .github/workflows"); }
  // a run of a pull request or of another branch says something about that change, not about the job
  const runs = JSON.parse(await gh("api", `repos/${home}/actions/workflows/${file}/runs?per_page=40&exclude_pull_requests=true`)).workflow_runs
    .filter((r) => r.event !== "pull_request" && (r.head_branch === "main" || ["release", "pull_request_target"].includes(r.event))).map((r) => ({ conclusion: r.conclusion, at: r.created_at, url: r.html_url }));
  const cron = scheduled(file, text);
  // 8 days: longer than the longest schedule, a week
  const isNew = !runs.length && Date.parse(at) - Date.parse(JSON.parse(await gh("api", `repos/${home}/actions/workflows/${file}`)).created_at) < 8 * 86_400_000;
  return [file, runState(runs, { isNew, overdue: Boolean(cron && runs.length && overdue(cron.crons, runs[0].at, new Date(at), 90)) })];
}
const workflows = Object.fromEntries(await all(files.map((file) => async () => {
  try { return await workflowRow(file); } catch (e) { if (!notFound(e)) throw e; return missing(file, "GitHub does not know it"); }
})));

let data = null;
try { data = await (await fetch("https://cilytics.flisk.si/data.json", { signal: AbortSignal.timeout(30_000) })).json(); } catch (e) { console.error(`Cilytics could not be read, findings are left out: ${firstLine(e)}`); }
const now = findingsNow(data, FIXER_NAMES);
const findings = now && Object.fromEntries(Object.entries(now).map(([k, v]) => [k, v.findings]));

const batches = prs.filter((p) => p.head === BATCH);
const page = { at, days, batch: { prs: batches.length, single: batches.filter((p) => new Set(p.headlines).size <= 1).length }, changes: changeRows({ changes: CHANGES, prs, findings, workflows, at }), jobs: jobRows(WORKFLOWS, workflows) };
const out = opt("out") ?? ".";
writeFileSync(join(out, "status.json"), `${JSON.stringify(page, null, 2)}\n`);
writeFileSync(join(out, "status.md"), markdown(page));
console.log(markdown(page));
