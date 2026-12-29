#!/usr/bin/env node
// Writes the repositories of --org whose default branch has a failed check, with the failing names, as JSON on stdout.
// The cloud task "fix red default branches" reads it. The red checks of a repository with an open CI repair pull request are left out (isCiRepair).
import { readFileSync } from "node:fs";
import { readCheckRuns } from "../lib/check-runs.mjs";
import { redRuns, isCiRepair, billingBlocked, sonarBlocked, running, inTurn, besideRepair, counted, updateHistory, reportMarkdown } from "../lib/red-defaults.mjs";
import { GUARD_NAMES, WHOLE_TREE } from "../lib/guards.mjs";
import { judgeLine, toJudge } from "../lib/to-judge.mjs";
import { newest } from "../lib/merge-green.mjs";
import { DAYS, fixesOf, kinds, kindsMarkdown, repeats } from "../lib/mistakes.mjs";
import { GUIDE, redWorkflows } from "../lib/red-workflows.mjs";
import { orgGh } from "../lib/org-pr.mjs";
import { brokenSites } from "../lib/site-watch.mjs";
import { tracedRepos } from "../lib/trace-watch.mjs";

const { opt, gh, api, firstLine, org, only } = orgGh(process.argv.slice(2), () => Infinity);
const repos = JSON.parse(gh("api", "--paginate", `orgs/${org}/repos?per_page=100&type=all`, "--jq", "[.[]|select(.archived==false and .fork==false)|{name,private,branch:.default_branch}]").replace(/\]\s*\[/g, ","));
// Sites that answer but do not work (scripts/site-watch.mjs, ADR-0026): no check is red for them, so they are added here.
let sites = {};
try { sites = brokenSites(readFileSync(opt("sites") ?? "/dev/null", "utf8")); } catch { /* the watch has not run yet */ }
// Side menus with a fault (scripts/menu-watch.mjs, ADR 0097). That watch runs once a day, so its list is good for a day and a half.
let menus = {};
try { menus = brokenSites(readFileSync(opt("menus") ?? "/dev/null", "utf8"), Date.now(), 36 * 3_600_000); } catch { /* the watch has not run yet */ }
// Tests that pass today and fail on a later day (scripts/day-watch.mjs, ADR 0113). Once a day too.
let days = {};
try { days = brokenSites(readFileSync(opt("days") ?? "/dev/null", "utf8"), Date.now(), 36 * 3_600_000); } catch { /* the watch has not run yet */ }
// Error groups from Flisk Traces (scripts/trace-watch.mjs, ADR 0044): one line per group, facts only, never an error's text.
let traced = {};
try { traced = tracedRepos(readFileSync(opt("traces") ?? "/dev/null", "utf8")); } catch { /* the watch has not run yet, or has no access */ }
// Kinds of mistakes that came back (lib/mistakes.mjs, ADR 0106), from what merged fixes say about themselves. Public repositories only: this list is public.
let fixes = [];
try {
  const since = new Date(Date.now() - DAYS * 86_400_000).toISOString().slice(0, 10);
  const q = encodeURIComponent(`org:${org} is:pr is:merged is:public "Mistake:" "Keeps:" in:body merged:>=${since}`);
  const found = [];
  for (let page = 1; page <= 10; page++) { // GitHub's search gives 1000 at most, the newest first here
    const { items } = api(`search/issues?q=${q}&sort=created&order=desc&per_page=100&page=${page}`);
    found.push(...items);
    if (items.length < 100) break;
  }
  fixes = fixesOf(found);
} catch (e) { console.error(`skip the kinds of mistakes: ${firstLine(e)}`); }
const again = repeats(fixes, `${org}/gel`);
// The warnings nobody judged yet (lib/to-judge.mjs, ADR 0111). Cilytics shows public repositories only.
try {
  const data = await (await fetch(process.env.CILYTICS_URL ?? "https://cilytics.flisk.si/data.json", { signal: AbortSignal.timeout(30_000) })).json();
  const line = judgeLine(toJudge(data, JSON.parse(readFileSync(new URL("../docs/gel-labels.json", import.meta.url), "utf8")), GUARD_NAMES, WHOLE_TREE), org);
  if (line) (again[`${org}/gel`] ??= []).push(line);
} catch (e) { console.error(`skip the warnings to judge: ${firstLine(e)}`); }
const red = [];
const everRed = [];
const blocked = [];
const sonar = [];
const held = new Set(); // still running, blocked or unreadable: not known to be green
for (const r of repos.filter((x) => !only || only.includes(x.name))) {
  try {
    const runs = readCheckRuns(api, `${org}/${r.name}`, r.branch);
    const { statuses } = api(`repos/${org}/${r.name}/commits/${r.branch}/status`);
    // a failed run's annotations say whether the job never started because of billing
    for (const run of runs.filter((x) => x.conclusion === "failure" && x.output?.annotations_count)) run.annotations = api(`repos/${org}/${r.name}/check-runs/${run.id}/annotations`);
    const stuck = newest(runs).filter((x) => x.conclusion === "failure" && billingBlocked(x)).map((x) => x.name);
    if (stuck.length) blocked.push({ repo: `${org}/${r.name}`, checks: stuck });
    const unpaid = sonarBlocked(runs, { isPrivate: r.private });
    if (unpaid.length) sonar.push({ repo: `${org}/${r.name}`, checks: unpaid });
    if (stuck.length || running(runs, statuses)) held.add(`${org}/${r.name}`);
    // a job that runs by the clock goes out of sight with the next commit (lib/red-workflows.mjs, ADR 0126). Unreadable: not known to be green.
    let flows = [];
    try { flows = redWorkflows(api, { repo: `${org}/${r.name}`, branch: r.branch, head: api(`repos/${org}/${r.name}/commits/${r.branch}`).sha }); }
    catch (e) { held.add(`${org}/${r.name}`); console.error(`skip the workflows of ${r.name}: ${firstLine(e)}`); }
    const failing = [...redRuns(runs, { isPrivate: r.private, statuses }), ...flows, ...(sites[`${org}/${r.name}`] ?? []), ...(menus[`${org}/${r.name}`] ?? []), ...(days[`${org}/${r.name}`] ?? []), ...(traced[`${org}/${r.name}`] ?? []), ...(again[`${org}/${r.name}`] ?? [])];
    if (!failing.length) continue;
    const open = api(`repos/${org}/${r.name}/pulls?state=open&per_page=100`).filter(isCiRepair);
    if (counted(failing).length) everRed.push({ repo: `${org}/${r.name}`, failing: counted(failing) });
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
if (opt("report")) (await import("node:fs")).writeFileSync(opt("report"), `${reportMarkdown(history, at, blocked, sonar)}${kindsMarkdown(kinds(fixes))}`);
console.log(JSON.stringify({ at, guide: `Red checks and lines that start with "Workflow". ${GUIDE}`, ...inTurn(red, at), blocked, sonar, kinds: kinds(fixes), history }, null, 2));
