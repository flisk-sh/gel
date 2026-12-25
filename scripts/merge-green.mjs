#!/usr/bin/env node
// Squash merges agent pull requests (branch claude/*, opened by --author and pushed to by nobody but --author and GEL) and GEL's org pull requests (ORG_JOBS) across --org once every check passed, so nobody has to
// click merge. Dry run unless --apply. Stays while a pull request's checks run, up to --wait minutes; with --wait-for <repo,repo>
// only a pull request of those repositories keeps it. With --run <its own run id> too, it stays for all of them, --full-wait minutes,
// when it pushed a full run out of the line (pushedOutFull).
// The rules are lib/merge-green.mjs. Why a job and not `gh pr merge --auto`: docs/adr/0006. Pin bumps: docs/adr/0014.
import { verdict, requiredOnly, requiredChecks, newest, backlogStep, capped, readStatuses, retryDue, cannotPass, needsFresh, freshStep, isFixPr, needsPushes, pushesPath, pushedOutFull, AGENT_AUTHOR, RETRY, ORG_PREFIX, SINCE, BACKLOG, DEPENDABOT } from "../lib/merge-green.mjs";
import { contributorVerdict, approvals, CONTRIBUTOR_EXCLUDED, CONTRIBUTORS_PER_RUN } from "../lib/merge-contributor.mjs";
import { orgGh } from "../lib/org-pr.mjs";

const argv = process.argv.slice(2);
const { opt, gh, api, post, firstLine, apply, signoff, org, only } = orgGh(argv, () => Infinity);
const author = opt("author") ?? AGENT_AUTHOR;
let wait = Number(opt("wait") ?? 0);
let waitFor = opt("wait-for")?.split(",").filter(Boolean);
if (waitFor && opt("run")) {
  try {
    if (pushedOutFull(api(`repos/${org}/gel/actions/workflows/merge-green.yml/runs?per_page=100`).workflow_runs, opt("run"))) {
      console.log("note  this run pushed a full one out of the line: it stays for every repository in its place");
      waitFor = undefined;
      wait = Number(opt("full-wait") ?? wait);
    }
  } catch (e) { console.log(`note  the runs before this one are not readable, so it stays for ${waitFor.join(", ")} only: ${firstLine(e)}`); }
}
const deadline = Date.now() + wait * 60_000;
const FIELDS = "url,createdAt,isDraft,labels,isCrossRepository,headRefName,headRefOid,baseRefName,reviewDecision,reviews,mergeable,commits,state,author,title,body,files";
// each merge deploys: one Dependabot merge per repo and ten in all per run, so a bad one is easy to find
const bumped = new Set();
const MAX_BUMPS = 10;
// gel's pull request this run brought up to main and is still testing: repository -> url (docs/adr/0040). Once that one is
// merged, closed or refused, the next one takes its turn in the same run (docs/adr/0051).
const testing = new Map();
// the same for the autofix pull requests (docs/adr/0038)
const landed = new Set();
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
  for (const [repo, url] of testing) if (!found.some((p) => p.url === url)) testing.delete(repo);
  let waiting = 0;
  for (const { url, repository } of new Map(found.map((p) => [p.url, p])).values()) {
    const name = repository.name;
    const stay = () => { if (!waitFor || waitFor.includes(name)) waiting++; };
    const repo = `${org}/${name}`;
    if (only && !only.includes(name)) continue;
    try {
      const pr = JSON.parse(gh("pr", "view", url, "--json", FIELDS));
      if (pr.state !== "OPEN") continue;
      // who pushed, by GitHub's record: a commit's author is only what the pusher wrote (pushedOnlyBy, lib/merge-green.mjs)
      if (needsPushes(pr)) pr.pushes = api(pushesPath(repo, pr.headRefName));
      const checks = api(`repos/${repo}/commits/${pr.headRefOid}/check-runs?per_page=100`);
      if (checks.total_count > checks.check_runs.length) { console.log(`skip  ${url} more than 100 check runs`); continue; }
      const readStatus = () => api(`repos/${repo}/commits/${pr.headRefOid}/status?per_page=100`);
      const { statuses } = readStatuses(readStatus, process.env.STATUS_TOKEN && (() => withToken(process.env.STATUS_TOKEN, readStatus)), () => { console.log(`note  ${url} commit statuses are not readable with either token: decided on check runs alone`); return { statuses: [] }; });
      // a pin bump, or a gel/batch PR of gelOnly producers, waits for the required checks alone (docs/adr/0014); GitHub still enforces them at merge
      const required = requiredOnly(pr) ? requiredChecks(() => api(`repos/${repo}/rules/branches/${baseOf(repo)}`)) : [];
      let v = verdict({ pr, repo: name, base: baseOf(repo), runs: await withoutImpossible(repo, checks.check_runs), statuses, required, author });
      const old = v.backlog;
      if (old) {
        const used = new Set([...mergedOld(), ...backlog.keys()]);
        used.delete(url);
        const behind = api(`repos/${repo}/compare/${baseOf(repo)}...${pr.headRefOid}`).behind_by;
        v = backlogStep({ used: used.size, repoTaken: [...backlog].some(([u, r]) => r === repo && u !== url), red: redBase(repo), behind });
      }
      if (v.verdict === "skip" && testing.get(repo) === url) testing.delete(repo);
      if (needsFresh(v, pr, name)) {
        v = freshStep(v, { behind: api(`repos/${repo}/compare/${baseOf(repo)}...${pr.headRefOid}`).behind_by, testing: testing.has(repo) && testing.get(repo) !== url });
        if (v.verdict === "hold") stay();
        if (v.verdict === "update" && apply) { testing.set(repo, url); post(`repos/${repo}/pulls/${url.split("/").pop()}/update-branch`, { expected_head_sha: pr.headRefOid }, "PUT"); stay(); }
      }
      const bot = pr.author?.login === DEPENDABOT;
      v = capped(v, { bot, repo, bumped, max: MAX_BUMPS });
      const fix = isFixPr(pr);
      if (fix) {
        v = capped(v, { bot: fix, repo, bumped: landed, max: MAX_BUMPS, what: "autofix merge" });
        // a job that waits on another has no check yet: the pull request looks green while its workflow still runs (gel#303)
        if (v.verdict === "merge" && api(`repos/${repo}/actions/runs?head_sha=${pr.headRefOid}&per_page=100`).workflow_runs.some((r) => r.status !== "completed")) v = { verdict: "wait", why: "a workflow is still running" };
      }
      console.log(`${v.verdict.padEnd(5)} ${url} ${v.why}`);
      if (old && v.verdict !== "hold") backlog.set(url, repo);
      if (old && apply && v.verdict === "update") { post(`repos/${repo}/pulls/${url.split("/").pop()}/update-branch`, { expected_head_sha: pr.headRefOid }, "PUT"); stay(); }
      if (v.verdict === "wait") stay();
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
      if (v.verdict === "merge" && apply) { if (bot) bumped.add(repo); if (fix) landed.add(repo); gh("pr", "merge", url, "--squash", ...(fix ? ["--delete-branch"] : []), "--match-head-commit", pr.headRefOid); if (testing.get(repo) === url) testing.delete(repo); }
    } catch (e) {
      console.log(`fail  ${url} ${firstLine(e)}`);
    }
  }
  return waiting;
}

// Pull requests from forks that a named approver approved (lib/merge-contributor.mjs, docs/adr/0032). One pass,
// after ours: an approved one that still waits for checks is taken up by the next run. A merge commit, never a squash.
const APPROVED_FORKS = `query($q: String!, $after: String) { search(query: $q, type: ISSUE, first: 100, after: $after) {
  pageInfo { hasNextPage endCursor }
  nodes { ... on PullRequest { number isCrossRepository repository { name } reviews(states: APPROVED) { totalCount } } } } }`;
function approvedForks() {
  const found = [];
  let after = null;
  do {
    const page = JSON.parse(gh("api", "graphql", "-f", `query=${APPROVED_FORKS}`, "-f", `q=org:${org} is:pr is:open draft:false archived:false sort:created-asc`, ...(after ? ["-f", `after=${after}`] : []))).data.search;
    found.push(...page.nodes.filter((p) => p.isCrossRepository && p.reviews.totalCount > 0));
    after = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null;
  } while (after);
  return found;
}
const all = (path) => JSON.parse(gh("api", "--paginate", "--slurp", path)).flat();

// Everything the verdict on one fork pull request rests on, read fresh.
async function judgeFork(name, number) {
  const repo = `${org}/${name}`;
  const pr = api(`repos/${repo}/pulls/${number}`);
  const head = pr.head.sha;
  const base = baseOf(repo);
  const reviews = all(`repos/${repo}/pulls/${number}/reviews?per_page=100`);
  const permissions = Object.fromEntries(approvals(reviews, head, pr.user?.login).map((r) => [r.user.login, api(`repos/${repo}/collaborators/${encodeURIComponent(r.user.login)}/permission`).permission]));
  const checks = api(`repos/${repo}/commits/${head}/check-runs?per_page=100`);
  if (checks.total_count > checks.check_runs.length) return { verdict: "skip", why: "more than 100 check runs", head };
  const readStatus = () => api(`repos/${repo}/commits/${head}/status?per_page=100`);
  // unlike our own pull requests, unreadable statuses are not taken as none: this one fails and stays open
  const { statuses } = readStatuses(readStatus, process.env.STATUS_TOKEN && (() => withToken(process.env.STATUS_TOKEN, readStatus)));
  return {
    head,
    ...contributorVerdict({
      pr, repo: name, base, reviews, permissions, statuses,
      files: all(`repos/${repo}/pulls/${number}/files?per_page=100`),
      timeline: all(`repos/${repo}/issues/${number}/timeline?per_page=100`),
      workflows: api(`repos/${repo}/actions/runs?head_sha=${head}&per_page=100`),
      runs: await withoutImpossible(repo, checks.check_runs),
      required: requiredChecks(() => api(`repos/${repo}/rules/branches/${base}`)),
    }),
  };
}

async function contributorPass() {
  if (["1", "true", "on", "yes"].includes(String(process.env.GEL_CONTRIBUTORS_PAUSE ?? "").toLowerCase())) { console.log("GEL_CONTRIBUTORS_PAUSE is set: contributor pull requests are left alone"); return; }
  // each merge deploys: one per repository and a few in all per run, so a bad one is easy to find
  const merged = new Set();
  for (const { number, repository: { name } } of approvedForks()) {
    const repo = `${org}/${name}`;
    const url = `https://github.com/${repo}/pull/${number}`;
    if ((only && !only.includes(name)) || CONTRIBUTOR_EXCLUDED.includes(name)) continue;
    try {
      let v = await judgeFork(name, number);
      if (v.verdict === "merge") {
        const red = redBase(repo);
        if (merged.has(repo) || merged.size >= CONTRIBUTORS_PER_RUN) Object.assign(v, { verdict: "hold", why: "its repository or this run already had its contributor merge" });
        else if (red.length) Object.assign(v, { verdict: "hold", why: `the default branch fails ${red.join(", ")}` });
      }
      console.log(`${v.verdict.padEnd(5)} ${url} contributor: ${v.why}`);
      if (v.verdict !== "merge") continue;
      // reading it all took a while: a new review, a hold label or another base since then must count
      const again = await judgeFork(name, number);
      if (again.verdict !== "merge" || again.head !== v.head) { console.log(`hold  ${url} contributor: changed while it was read: ${again.why}`); continue; }
      merged.add(repo);
      // --match-head-commit: merge exactly the commit that was approved and checked.
      if (apply) gh("pr", "merge", url, "--merge", "--match-head-commit", v.head);
    } catch (e) {
      console.log(`fail  ${url} ${firstLine(e)}`);
    }
  }
}

while ((await pass()) && Date.now() < deadline) await new Promise((r) => setTimeout(r, Number(opt("every") ?? 60) * 1000));
try { await contributorPass(); } catch (e) { console.log(`fail  contributor pull requests: ${firstLine(e)}`); }
