#!/usr/bin/env node
// Writes the repositories of --org whose default branch has a failed check, with the failing names, as JSON on stdout.
// The cloud task "fix red default branches" reads it. A repository with an open claude/ `fix(` pull request is left out.
import { readFileSync } from "node:fs";
import { redRuns, billingBlocked, noPlanRuns, running, rotate, updateHistory, reportMarkdown } from "../lib/red-defaults.mjs";
import { newest } from "../lib/merge-green.mjs";
import { fleetGh } from "../lib/fleet-pr.mjs";

const { opt, gh, api, firstLine, org, only } = fleetGh(process.argv.slice(2), () => Infinity);
const repos = JSON.parse(gh("api", "--paginate", `orgs/${org}/repos?per_page=100&type=all`, "--jq", "[.[]|select(.archived==false and .fork==false)|{name,private,branch:.default_branch}]").replace(/\]\s*\[/g, ","));
const red = [];
const everRed = [];
const blocked = [];
const held = new Set(); // still running, blocked or unreadable: not known to be green
for (const r of repos.filter((x) => !only || only.includes(x.name))) {
  try {
    const runs = api(`repos/${org}/${r.name}/commits/${r.branch}/check-runs?per_page=100`).check_runs;
    const { statuses } = api(`repos/${org}/${r.name}/commits/${r.branch}/status`);
    // a failed run's annotations say whether the job never started because of billing
    for (const run of runs.filter((x) => x.conclusion === "failure" && x.output?.annotations_count)) run.annotations = api(`repos/${org}/${r.name}/check-runs/${run.id}/annotations`);
    const stuck = newest(runs).filter((x) => x.conclusion === "failure" && billingBlocked(x)).map((x) => x.name);
    if (stuck.length) blocked.push({ repo: `${org}/${r.name}`, checks: stuck, why: "billing" });
    const noPlan = noPlanRuns(runs, { isPrivate: r.private });
    if (noPlan.length) blocked.push({ repo: `${org}/${r.name}`, checks: noPlan, why: "private-sonar" });
    if (stuck.length || running(runs, statuses)) held.add(`${org}/${r.name}`);
    const failing = redRuns(runs, { isPrivate: r.private, statuses });
    if (!failing.length) continue;
    const open = api(`repos/${org}/${r.name}/pulls?state=open&per_page=100`).filter((p) => p.head.ref.startsWith("claude/") && /^fix(\(|:)/.test(p.title));
    everRed.push({ repo: `${org}/${r.name}`, failing });
    if (!open.length) red.push({ repo: `${org}/${r.name}`, branch: r.branch, private: r.private, failing });
  } catch (e) { held.add(`${org}/${r.name}`); console.error(`skip ${r.name} ${firstLine(e)}`); }
}
const at = new Date().toISOString();
let before = {};
try { before = JSON.parse(readFileSync(opt("previous") ?? "/dev/null", "utf8")).history ?? {}; } catch { /* first run */ }
// a repository that was only skipped for an open fix PR is still red; the fix PR that merged is the one to name
const mergedFix = (repo) => { try { return api(`search/issues?q=${encodeURIComponent(`repo:${repo} is:pr is:merged head:claude/ fix(ci)`)}&sort=updated&per_page=1`).items?.[0]?.html_url; } catch { return undefined; } };
const history = updateHistory(before, everRed, at, mergedFix, held);
if (opt("report")) (await import("node:fs")).writeFileSync(opt("report"), reportMarkdown(history, at, blocked));
console.log(JSON.stringify({ at, red: rotate(red, at), blocked, history }, null, 2));
