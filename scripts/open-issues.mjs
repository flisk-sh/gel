#!/usr/bin/env node
// Writes the open issues of the public repositories of --org that an agent can work on, as JSON on stdout.
// The cloud tasks that close issues read it. Pull requests, bug hunts, issues an open claude/ PR already closes and
// issues labelled for a person (hold, needs-info, wontfix ...) are left out. A repository GitHub blocks, flisk-sh/secrets
// (it has its own task) and private repositories (their CI may be billing-blocked) are skipped.
import { queue, finishedHunts, reportMarkdown, retry, setAside } from "../lib/open-issues.mjs";
import { fleetGh } from "../lib/fleet-pr.mjs";

const g = fleetGh(process.argv.slice(2), () => Infinity);
const { opt, firstLine, org, only } = g;
const gh = (...a) => retry(() => g.gh(...a));
const api = (...a) => retry(() => g.api(...a));
const SKIP = new Set(["secrets", ...(process.env.OPEN_ISSUES_SKIP ?? "").split(",").filter(Boolean)]);
const repos = JSON.parse(gh("api", "--paginate", `orgs/${org}/repos?per_page=100&type=public`, "--jq", "[.[]|select(.archived==false and .fork==false and .has_issues==true and .open_issues_count>0)|{name,branch:.default_branch,count:.open_issues_count}]").replace(/\]\s*\[/g, ","));
console.error(`${repos.length} repositories with open issues or pull requests`);
// The GEL App has no Issues permission, and without it /issues answers with the pull requests only (the first CI run listed
// 0 issues). ISSUES_TOKEN is the workflow's own token, which has issues: read and reads any public repository.
function asIssueReader(fn) {
  const appToken = process.env.GH_TOKEN;
  if (process.env.ISSUES_TOKEN) process.env.GH_TOKEN = process.env.ISSUES_TOKEN;
  try { return fn(); } finally {
    if (appToken === undefined) delete process.env.GH_TOKEN; // assigning undefined would store the text "undefined"
    else process.env.GH_TOKEN = appToken;
  }
}
const out = [];
const lists = [];
for (const r of repos.filter((x) => !SKIP.has(x.name) && (!only || only.includes(x.name)))) {
  try {
    const issues = asIssueReader(() => JSON.parse(gh("api", "--paginate", `repos/${org}/${r.name}/issues?state=open&per_page=100`).replace(/\]\s*\[/g, ",")));
    const pulls = api(`repos/${org}/${r.name}/pulls?state=open&per_page=100`);
    const open = issues.filter((i) => !i.pull_request);
    console.error(`${r.name}: ${open.length} open issues (API count ${r.count})`);
    if (!open.length && issues.length === r.count && r.count > 0) console.error(`warn ${r.name}: every item is a pull request; the token may lack the issues permission`);
    if (!open.length) continue;
    const commented = new Set(open.filter((i) => i.comments > 0).map((i) => i.number));
    const commentsOf = (n) => (commented.has(n) ? asIssueReader(() => api(`repos/${org}/${r.name}/issues/${n}/comments?per_page=100`)) : []);
    const { work, aside } = setAside(queue(issues, pulls, { limit: Infinity }), commentsOf);
    const hunts = finishedHunts(issues);
    const taken = open.filter((i) => pulls.some((p) => p.head.ref.startsWith("claude/") && new RegExp(`(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\\s+#${i.number}\\b`, "i").test(`${p.title}\n${p.body ?? ""}`))).length;
    lists.push({ repo: `${org}/${r.name}`, open: open.length, queued: work.length, taken, aside, hunts });
    if (work.length || hunts.length) out.push({ repo: `${org}/${r.name}`, branch: r.branch, open: open.length, taken, hunts, queue: work });
  } catch (e) { console.error(`skip ${r.name} ${firstLine(e)}`); }
}
const at = new Date().toISOString();
if (opt("report")) (await import("node:fs")).writeFileSync(opt("report"), reportMarkdown(lists, at));
// most work first, so a task that handles the first repositories takes the biggest backlogs
out.sort((a, b) => b.queue.length - a.queue.length || b.open - a.open);
console.log(JSON.stringify({ at, repos: out }, null, 2));
