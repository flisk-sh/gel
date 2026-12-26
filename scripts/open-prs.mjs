#!/usr/bin/env node
// Writes the open pull requests of the public repositories of --org that need an agent, as JSON on stdout, each with why:
// failing checks, merge state, size, whether it comes from a fork. The cloud tasks that review and unstick pull requests
// read it. flisk-sh/secrets (a person merges there) and private repositories are skipped.
import { readCheckRuns } from "../lib/check-runs.mjs";
import { describe, needsAgent, rank, urgent, reportMarkdown } from "../lib/open-prs.mjs";
import { retry } from "../lib/open-issues.mjs";
import { orgGh } from "../lib/org-pr.mjs";

const g = orgGh(process.argv.slice(2), () => Infinity);
const { opt, firstLine, org, only } = g;
const gh = (...a) => retry(() => g.gh(...a));
const api = (...a) => retry(() => g.api(...a));
const SKIP = new Set(["secrets", ...(process.env.OPEN_PRS_SKIP ?? "").split(",").filter(Boolean)]);
const repos = JSON.parse(gh("api", "--paginate", `orgs/${org}/repos?per_page=100&type=public`, "--jq", "[.[]|select(.archived==false and .fork==false and .open_issues_count>0)|{name,branch:.default_branch}]").replace(/\]\s*\[/g, ","));
const now = Date.now();
const out = [];
for (const r of repos.filter((x) => !SKIP.has(x.name) && (!only || only.includes(x.name)))) {
  try {
    const list = api(`repos/${org}/${r.name}/pulls?state=open&per_page=100`);
    const prs = [];
    for (const p of list) {
      const pr = api(`repos/${org}/${r.name}/pulls/${p.number}`);
      const runs = readCheckRuns(api, `${org}/${r.name}`, pr.head.sha);
      const comments = api(`repos/${org}/${r.name}/issues/${p.number}/comments?per_page=100`);
      const d = describe(pr, runs, comments, now);
      if (needsAgent(d)) prs.push(d);
    }
    if (list.length) console.error(`${r.name}: ${list.length} open, ${prs.length} need an agent`);
    if (prs.length) out.push({ repo: `${org}/${r.name}`, branch: r.branch, prs: rank(prs) });
  } catch (e) { console.error(`skip ${r.name} ${firstLine(e)}`); }
}
const at = new Date().toISOString();
if (opt("report")) (await import("node:fs")).writeFileSync(opt("report"), reportMarkdown(out, at));
out.sort((a, b) => Number(b.prs.some(urgent)) - Number(a.prs.some(urgent)) || b.prs.length - a.prs.length);
console.log(JSON.stringify({ at, repos: out }, null, 2));
