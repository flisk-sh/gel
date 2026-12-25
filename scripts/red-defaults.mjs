#!/usr/bin/env node
// Writes the repositories of --org whose default branch has a failed check, with the failing names, as JSON on stdout.
// The cloud task "fix red default branches" reads it. The red checks of a repository with an open CI repair pull request are left out (isCiRepair).
import { readFileSync } from "node:fs";
import { redRuns, isCiRepair, billingBlocked, sonarBlocked, running, inTurn, besideRepair, updateHistory, reportMarkdown } from "../lib/red-defaults.mjs";
import { newest } from "../lib/merge-green.mjs";
import { orgGh } from "../lib/org-pr.mjs";
import { brokenSites } from "../lib/site-watch.mjs";
import { tracedRepos } from "../lib/trace-watch.mjs";
import { issueLines, readIssues } from "../lib/visitor-issues.mjs";

const argvHas = (k) => process.argv.includes(`--${k}`);
const { opt, gh, api, firstLine, org, only } = orgGh(process.argv.slice(2), () => Infinity);
const repos = JSON.parse(gh("api", "--paginate", `orgs/${org}/repos?per_page=100&type=all`, "--jq", "[.[]|select(.archived==false and .fork==false)|{name,private,branch:.default_branch}]").replace(/\]\s*\[/g, ","));
// Sites that answer but do not work (scripts/site-watch.mjs, ADR-0026): no check is red for them, so they are added here.
let sites = {};
try { sites = brokenSites(readFileSync(opt("sites") ?? "/dev/null", "utf8")); } catch { /* the watch has not run yet */ }
// Error groups from Flisk Traces (scripts/trace-watch.mjs, ADR 0044): one line per group, facts only, never an error's text.
let traced = {};
try { traced = tracedRepos(readFileSync(opt("traces") ?? "/dev/null", "utf8")); } catch { /* the watch has not run yet, or has no access */ }
// Buttons that failed or led nowhere for a visitor (Flisk Analytics, ADR 0064).
const visited = argvHas("visitors") ? issueLines(await readIssues(), { org, names: repos.map((r) => r.name), changed: (name) => {
  try { return api(`repos/${org}/${name}/commits?per_page=1`)[0].commit.committer.date; } catch { return new Date().toISOString(); } // unknown: leave it out
} }) : {};
const red = [];
const everRed = [];
const blocked = [];
const sonar = [];
const held = new Set(); // still running, blocked or unreadable: not known to be green
for (const r of repos.filter((x) => !only || only.includes(x.name))) {
  try {
    const runs = api(`repos/${org}/${r.name}/commits/${r.branch}/check-runs?per_page=100`).check_runs;
    const { statuses } = api(`repos/${org}/${r.name}/commits/${r.branch}/status`);
    // a failed run's annotations say whether the job never started because of billing
    for (const run of runs.filter((x) => x.conclusion === "failure" && x.output?.annotations_count)) run.annotations = api(`repos/${org}/${r.name}/check-runs/${run.id}/annotations`);
    const stuck = newest(runs).filter((x) => x.conclusion === "failure" && billingBlocked(x)).map((x) => x.name);
    if (stuck.length) blocked.push({ repo: `${org}/${r.name}`, checks: stuck });
    const unpaid = sonarBlocked(runs, { isPrivate: r.private });
    if (unpaid.length) sonar.push({ repo: `${org}/${r.name}`, checks: unpaid });
    if (stuck.length || running(runs, statuses)) held.add(`${org}/${r.name}`);
    const failing = [...redRuns(runs, { isPrivate: r.private, statuses }), ...(sites[`${org}/${r.name}`] ?? []), ...(traced[`${org}/${r.name}`] ?? []), ...(visited[`${org}/${r.name}`] ?? [])];
    if (!failing.length) continue;
    const open = api(`repos/${org}/${r.name}/pulls?state=open&per_page=100`).filter(isCiRepair);
    everRed.push({ repo: `${org}/${r.name}`, failing });
    const left = open.length ? besideRepair(failing) : failing;
    if (left.length) red.push({ repo: `${org}/${r.name}`, branch: r.branch, private: r.private, failing: left });
  } catch (e) { held.add(`${org}/${r.name}`); console.error(`skip ${r.name} ${firstLine(e)}`); }
}
const at = new Date().toISOString();
let before = {};
try { before = JSON.parse(readFileSync(opt("previous") ?? "/dev/null", "utf8")).history ?? {}; } catch { /* first run */ }
// a repository that was only skipped for an open fix PR is still red; the fix PR that merged is the one to name
const mergedFix = (repo) => { try { return api(`search/issues?q=${encodeURIComponent(`repo:${repo} is:pr is:merged head:claude/ fix(ci)`)}&sort=updated&per_page=1`).items?.[0]?.html_url; } catch { return undefined; } };
const history = updateHistory(before, everRed, at, mergedFix, held);
if (opt("report")) (await import("node:fs")).writeFileSync(opt("report"), reportMarkdown(history, at, blocked, sonar));
console.log(JSON.stringify({ at, ...inTurn(red, at), blocked, sonar, history }, null, 2));
