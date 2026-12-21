#!/usr/bin/env node
// Squash merges agent pull requests (branch claude/*, by --author) and GEL's org pull requests (ORG_JOBS) across --org once every check passed, so nobody has to
// click merge. Dry run unless --apply. Stays while a pull request's checks run, up to --wait minutes.
// The rules are lib/merge-green.mjs. Why a job and not `gh pr merge --auto`: docs/adr/0006. Pin bumps: docs/adr/0014.
import { verdict, requiredOnly, newest, backlogStep, capped, readStatuses, retryDue, cannotPass, RETRY, ORG_PREFIX, SINCE, BACKLOG, DEPENDABOT } from "../lib/merge-green.mjs";
import { orgGh } from "../lib/org-pr.mjs";

const argv = process.argv.slice(2);
const { opt, gh, api, post, firstLine, apply, signoff, org, only } = orgGh(argv, () => Infinity);
const author = opt("author") ?? "odykyi";
const deadline = Date.now() + Number(opt("wait") ?? 0) * 60_000;
const FIELDS = "url,createdAt,isDraft,labels,isCrossRepository,headRefName,headRefOid,baseRefName,reviewDecision,mergeable,commits,state,author,title,body,files";
// each merge deploys: one Dependabot merge per repo and ten in all per run, so a bad one is easy to find
const bumped = new Set();
const MAX_BUMPS = 10;
// backlog pull requests this run merged or updated: url -> repository
const backlog = new Map();
const mergedOld = () => JSON.parse(gh("search", "prs", "--owner", org, "--author", author, "--created", `<${SINCE}`, "--merged", "--merged-at", `>=${new Date(Date.now() - 3600_000).toISOString().slice(0, 19)}Z`, "--limit", "50", "--json", "url")).map((p) => p.url);
const redBase = (repo) => newest(api(`repos/${repo}/commits/${baseOf(repo)}/check-runs?per_page=100`).check_runs).filter((r) => r.conclusion === "failure").map((r) => r.name);

// gh reads GH_TOKEN from the environment, and every call here is synchronous.
const withToken = (token, run) => {
  const was = process.env.GH_TOKEN;
  process.env.GH_TOKEN = token;
  try { return run(); } finally { process.env.GH_TOKEN = was; }
};

const bases = new Map();
const baseOf = (repo) => {
  if (!bases.has(repo)) bases.set(repo, api(`repos/${repo}`));
  return bases.get(repo).default_branch;
};

const sonar = new Map();
async function withoutImpossible(repo, runs) {
  if (!runs.some((r) => r.app?.slug === "sonarqubecloud" && r.conclusion === "cancelled")) return runs;
  baseOf(repo);
  const isPublic = bases.get(repo).private === false;
  if (isPublic && !sonar.has(repo)) sonar.set(repo, (await fetch(`https://sonarcloud.io/api/components/show?component=${encodeURIComponent(repo.replace("/", "_"))}`)).status);
  return runs.filter((r) => !cannotPass(r, { isPublic, projectStatus: sonar.get(repo) }));
}

async function pass() {
  const search = (...a) => JSON.parse(gh("search", "prs", "--owner", org, "--state", "open", "--limit", "200", "--json", "url,repository", ...a));
  const found = [...search("--author", author, "--created", `>=${SINCE}`), ...search("--author", author, "--created", `<${SINCE}`), ...search("--author", DEPENDABOT)];
  // `head:` matches a prefix, so one search finds every org job's branch; verdict() skips the other gel/* branches. One search
  // per branch was 16 a pass, and two passes in a minute broke GitHub's limit of 30 searches a minute.
  found.push(...search("--head", ORG_PREFIX));
  for (const url of BACKLOG) found.push({ url, repository: { name: url.split("/")[4] } });
  let waiting = 0;
  for (const { url, repository } of new Map(found.map((p) => [p.url, p])).values()) {
    const name = repository.name;
    const repo = `${org}/${name}`;
    if (only && !only.includes(name)) continue;
    try {
      const pr = JSON.parse(gh("pr", "view", url, "--json", FIELDS));
      if (pr.state !== "OPEN") continue;
      const checks = api(`repos/${repo}/commits/${pr.headRefOid}/check-runs?per_page=100`);
      if (checks.total_count > checks.check_runs.length) { console.log(`skip  ${url} more than 100 check runs`); continue; }
      const readStatus = () => api(`repos/${repo}/commits/${pr.headRefOid}/status?per_page=100`);
      const { statuses } = readStatuses(readStatus, process.env.STATUS_TOKEN && (() => withToken(process.env.STATUS_TOKEN, readStatus)), () => { console.log(`note  ${url} commit statuses are not readable with either token: decided on check runs alone`); return { statuses: [] }; });
      // a pin bump, or a gel/batch PR of gelOnly producers, waits for the required checks alone (docs/adr/0014); GitHub still enforces them at merge
      const required = requiredOnly(pr) ? api(`repos/${repo}/rules/branches/${baseOf(repo)}`).filter((r) => r.type === "required_status_checks").flatMap((r) => r.parameters.required_status_checks.map((c) => c.context)) : [];
      let v = verdict({ pr, repo: name, base: baseOf(repo), runs: await withoutImpossible(repo, checks.check_runs), statuses, required });
      const old = v.backlog;
      if (old) {
        const used = new Set([...mergedOld(), ...backlog.keys()]);
        used.delete(url);
        const behind = api(`repos/${repo}/compare/${baseOf(repo)}...${pr.headRefOid}`).behind_by;
        v = backlogStep({ used: used.size, repoTaken: [...backlog].some(([u, r]) => r === repo && u !== url), red: redBase(repo), behind });
      }
      const bot = pr.author?.login === DEPENDABOT;
      v = capped(v, { bot, repo, bumped, max: MAX_BUMPS });
      console.log(`${v.verdict.padEnd(5)} ${url} ${v.why}`);
      if (old && v.verdict !== "hold") backlog.set(url, repo);
      if (old && apply && v.verdict === "update") { post(`repos/${repo}/pulls/${url.split("/").pop()}/update-branch`, { expected_head_sha: pr.headRefOid }, "PUT"); waiting++; }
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
      if (bot && v.verdict === "update" && apply) { bumped.add(repo); post(`repos/${repo}/pulls/${url.split("/").pop()}/update-branch`, { expected_head_sha: pr.headRefOid }, "PUT"); }
      if (v.verdict === "merge" && apply) { if (bot) bumped.add(repo); gh("pr", "merge", url, "--squash", "--match-head-commit", pr.headRefOid); }
    } catch (e) {
      console.log(`fail  ${url} ${firstLine(e)}`);
    }
  }
  return waiting;
}

while ((await pass()) && Date.now() < deadline) await new Promise((r) => setTimeout(r, 60_000));
