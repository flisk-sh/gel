#!/usr/bin/env node
// Squash merges agent pull requests (branch claude/*, by --author) across --org once every check passed, so nobody has to
// click merge. Dry run unless --apply. Stays while a pull request's checks run, up to --wait minutes.
// The rules are lib/merge-green.mjs. Why a job and not `gh pr merge --auto`: docs/adr/0006.
import { verdict, retryDue, RETRY, EXCLUDED, SINCE } from "../lib/merge-green.mjs";
import { fleetGh } from "../lib/fleet-pr.mjs";

const argv = process.argv.slice(2);
const { opt, gh, api, post, firstLine, apply, signoff, org, only } = fleetGh(argv, () => Infinity);
const author = opt("author") ?? "odykyi";
const deadline = Date.now() + Number(opt("wait") ?? 0) * 60_000;
const FIELDS = "url,createdAt,isDraft,labels,isCrossRepository,headRefName,headRefOid,baseRefName,reviewDecision,mergeable,commits,state,files,changedFiles";

const bases = new Map();
const baseOf = (repo) => {
  if (!bases.has(repo)) bases.set(repo, api(`repos/${repo}`).default_branch);
  return bases.get(repo);
};

function pass() {
  const found = JSON.parse(gh("search", "prs", "--owner", org, "--author", author, "--state", "open", "--created", `>=${SINCE}`, "--limit", "200", "--json", "url,repository"));
  let waiting = 0;
  for (const { url, repository } of found) {
    const name = repository.name;
    const repo = `${org}/${name}`;
    // gel is excluded too, but its guard pull requests are let through by verdict()
    if ((EXCLUDED.includes(name) && name !== "gel") || (only && !only.includes(name))) continue;
    try {
      const pr = JSON.parse(gh("pr", "view", url, "--json", FIELDS));
      if (pr.state !== "OPEN") continue;
      const checks = api(`repos/${repo}/commits/${pr.headRefOid}/check-runs?per_page=100`);
      if (checks.total_count > checks.check_runs.length) { console.log(`skip  ${url} more than 100 check runs`); continue; }
      const { statuses } = api(`repos/${repo}/commits/${pr.headRefOid}/status?per_page=100`);
      const v = verdict({ pr, repo: name, base: baseOf(repo), runs: checks.check_runs, statuses });
      console.log(`${v.verdict.padEnd(5)} ${url} ${v.why}`);
      if (v.verdict === "wait") waiting++;
      if (v.failedRuns) {
        const notes = Object.fromEntries(v.failedRuns.map((r) => [r.id, api(`repos/${repo}/check-runs/${r.id}/annotations`).map((a) => a.message ?? "")]));
        if (retryDue({ pr, failed: v.failedRuns, notes })) {
          console.log(`retry ${url} checks never started`);
          if (apply) {
            const { tree } = api(`repos/${repo}/git/commits/${pr.headRefOid}`);
            const commit = post(`repos/${repo}/git/commits`, { message: `${RETRY}\n\n${signoff}`, tree: tree.sha, parents: [pr.headRefOid] });
            // not forced: if someone pushed meanwhile, this is refused and their push runs the checks
            post(`repos/${repo}/git/refs/heads/${pr.headRefName}`, { sha: commit.sha }, "PATCH");
          }
        }
      }
      // --match-head-commit: merge exactly the commit whose checks were read.
      if (v.verdict === "merge" && apply) gh("pr", "merge", url, "--squash", "--match-head-commit", pr.headRefOid);
    } catch (e) {
      console.log(`fail  ${url} ${firstLine(e)}`);
    }
  }
  return waiting;
}

while (pass() && Date.now() < deadline) await new Promise((r) => setTimeout(r, 60_000));
