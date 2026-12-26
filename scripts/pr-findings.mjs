#!/usr/bin/env node
// Fix what the scanners posted on open claude/* pull requests, before the merge job looks at them (ADR 0029, lib/pr-findings.mjs).
//   node scripts/pr-findings.mjs [--apply] [--org flisk-sh] [--only repo,repo] [--pr repo#N] [--max 10]
// Three jobs: recompute a `SonarCloud` check that is behind with an empty commit, rewrite the lines the scanners named, and where GEL guards failed in a repository without gel-fix.yml, run the
// fixers that workflow runs (scripts/fix-pr.mjs).
// Without --apply it says what it would push. --pr looks at one pull request, merged or closed ones too (dry run only).
// GH_TOKEN needs code scanning alerts: read, contents and pull requests: write. GEL_PAUSE=1 stops it. No repository code runs.
import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { readCheckRuns } from "../lib/check-runs.mjs";
import { CO_AUTHOR } from "../lib/credit.mjs";
import { RETRY } from "../lib/merge-green.mjs";
import { orgGh } from "../lib/org-pr.mjs";
import { MARK as FIXED } from "./fix-pr.mjs";
import { behind, guardsFailed, leftAlone, RESCAN, MARK, message, mine, plan, rewrite } from "../lib/pr-findings.mjs";

const GIT = ["/usr/bin/git", "/opt/homebrew/bin/git", "/usr/local/bin/git"].find((p) => existsSync(p)) ?? "/usr/bin/git";

/** git with the token in the environment only, so it is never written to the clone or shown on a command line. */
export function gitWith(token) {
  const auth = token ? { GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: "http.https://github.com/.extraheader", GIT_CONFIG_VALUE_0: `AUTHORIZATION: basic ${Buffer.from(`x-access-token:${token}`).toString("base64")}` } : {};
  return (cwd, ...a) => execFileSync(GIT, a, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 26, env: { ...process.env, ...auth } });
}

/** One pull request: what was rewritten and what was left. push false: a dry run. */
export function fixOne({ api, git, remote, pr, repo, push, signoff = "" }) {
  let alerts;
  try { alerts = api(`repos/${repo}/code-scanning/alerts?ref=refs/pull/${pr.number}/merge&state=open&per_page=100`); }
  catch (e) { if (/no analysis found|HTTP 404/i.test(String(e.stderr ?? e.message))) return null; throw e; }
  if (!alerts.length) return null;
  const changed = api(`repos/${repo}/pulls/${pr.number}/files?per_page=100`);
  const { todo, left } = plan(alerts, changed);
  if (!todo.length) return { fixed: [], files: [], left };
  if (api(`repos/${repo}/pulls/${pr.number}/commits?per_page=100`).some((c) => c.commit.message.includes(MARK))) return { fixed: [], files: [], left: [...left, ...todo.map((t) => ({ number: t.number, rule: t.rule, why: "GEL already pushed once to this pull request" }))] };
  const dir = mkdtempSync(join(tmpdir(), "pr-findings-"));
  try {
    git(dir, "init", "-q");
    git(dir, "fetch", "-q", "--depth", "1", remote(repo), `refs/pull/${pr.number}/head`, ...new Set(todo.map((t) => t.sha)));
    git(dir, "checkout", "-q", "--detach", pr.head.sha);
    const scanned = (sha, file) => { try { return git(dir, "show", `${sha}:${file}`); } catch { return null; } };
    const out = rewrite(dir, todo, scanned);
    const result = { fixed: out.fixed, files: out.files, left: [...left, ...out.left] };
    if (out.files.length && push) {
      git(dir, "add", "--", ...out.files);
      git(dir, "-c", "user.name=GEL fix", "-c", "user.email=noreply@flisk.sh", "commit", "-q", "-m", `${message(out.fixed)}\n\n${signoff || `Signed-off-by: GEL fix <noreply@flisk.sh>\n${CO_AUTHOR}`}`);
      // not forced: a branch that moved since it was read keeps its new commit, and the next run looks again
      git(dir, "push", "-q", remote(repo), `HEAD:refs/heads/${pr.head.ref}`);
    }
    return result;
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

const FIX_PR = join(dirname(fileURLToPath(import.meta.url)), "fix-pr.mjs");
// the fixers read a branch anyone with push access wrote: they get no token
const bare = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => !/TOKEN|KEY|SECRET|GITHUB_|GIT_CONFIG/.test(k)));

/** The guard fixers of gel-fix.yml on one pull request, in a clone of it. Returns the files it would push, or why not. */
export function guardFix({ api, git, remote, pr, repo, push, fixPr = FIX_PR }) {
  const commits = api(`repos/${repo}/pulls/${pr.number}/commits?per_page=100`);
  if (commits.some((c) => c.commit.message.includes(FIXED))) return { files: [], why: "GEL already pushed once to this pull request" };
  const dir = mkdtempSync(join(tmpdir(), "pr-guards-"));
  try {
    git(dir, "init", "-q");
    git(dir, "fetch", "-q", remote(repo), `refs/pull/${pr.number}/head`, pr.base.sha);
    git(dir, "checkout", "-q", "-B", pr.head.ref, pr.head.sha);
    const out = execFileSync(process.execPath, [fixPr, "--base", pr.base.sha, "--repo", repo, "--branch", pr.head.ref, "--no-push", "--self-merging"], { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: bare(), timeout: 180_000 });
    if (git(dir, "rev-parse", "HEAD").trim() === pr.head.sha) return { files: [], why: "no fixer for what failed" };
    const files = git(dir, "diff", "--name-only", pr.head.sha, "HEAD").split("\n").filter(Boolean);
    const no = files.map((f) => leftAlone(f) && `${f}: ${leftAlone(f)}`).find(Boolean);
    if (no) return { files: [], why: `not pushed, ${no}` };
    if (push) git(dir, "push", "-q", remote(repo), `HEAD:refs/heads/${pr.head.ref}`);
    return { files, log: out };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

/** Adds one empty commit where the SonarCloud check is behind the alerts. True when it did (or would). */
export function rescan({ api, post, repo, pr, push, signoff = "", now = Date.now() }) {
  const runs = readCheckRuns(api, repo, pr.head.sha).map((r) => ({ name: r.name, conclusion: r.conclusion, app: r.app?.slug, completed_at: r.completed_at }));
  const open = () => api(`repos/${repo}/code-scanning/alerts?ref=refs/pull/${pr.number}/merge&tool_name=SonarCloud&state=open&per_page=1`).length;
  if (!runs.some((r) => r.name === "SonarCloud" && r.conclusion === "failure") || !behind(runs, open(), now)) return false;
  if (api(`repos/${repo}/pulls/${pr.number}/commits?per_page=100`).some((c) => c.commit.message.includes(RESCAN))) return false;
  if (!push) return true;
  const { tree } = api(`repos/${repo}/git/commits/${pr.head.sha}`);
  // merge-green's own "run the checks again" headline, so org jobs do not count it as a hand commit
  const commit = post(`repos/${repo}/git/commits`, { message: `${RETRY}\n\nThe SonarCloud check was behind the closed alerts ${RESCAN}\n\n${signoff}`.trim(), tree: tree.sha, parents: [pr.head.sha] });
  post(`repos/${repo}/git/refs/heads/${pr.head.ref}`, { sha: commit.sha, force: false }, "PATCH");
  return true;
}

function main(argv) {
  const g = orgGh(argv, (v) => Number(v ?? 10));
  const { api, gh, post, apply, opt, org, only, max, signoff, firstLine } = g;
  const log = (s) => { console.log(s); if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${s}\n`); };
  const git = gitWith(process.env.GH_TOKEN || gh("auth", "token").trim());
  const remote = (repo) => `https://github.com/${repo}.git`;
  const one = opt("pr");
  let list;
  if (one) {
    const [name, number] = one.split("#");
    list = [{ repo: `${org}/${name}`, number: Number(number), scanned: true, red: true, sonar: true }];
  } else {
    // one search for the org, then only the pull requests a scanner said something on are read
    const q = `org:${org} is:pr is:open is:public draft:false archived:false head:claude/`; // only agent branches: one page holds them all
    const found = api("graphql", "-f", `q=${q}`, "-f", "query=query($q:String!){search(query:$q,type:ISSUE,first:100){nodes{...on PullRequest{number headRefName isCrossRepository repository{nameWithOwner} reviewThreads(last:50){nodes{isResolved isOutdated comments(first:1){nodes{author{login}}}}} commits(last:1){nodes{commit{statusCheckRollup{contexts(first:100){nodes{...on CheckRun{name conclusion}}}}}}}}}}}");
    list = found.data.search.nodes
      .filter((p) => !p.isCrossRepository && p.headRefName?.startsWith("claude/") && (!only || only.includes(p.repository.nameWithOwner.split("/")[1])))
      .map((p) => ({
        repo: p.repository.nameWithOwner, number: p.number,
        scanned: p.reviewThreads.nodes.some((t) => !t.isResolved && !t.isOutdated && t.comments.nodes[0]?.author?.login === "github-advanced-security"),
        checks: (p.commits.nodes[0]?.commit.statusCheckRollup?.contexts.nodes ?? []).map((c) => ({ name: c.name ?? "", conclusion: c.conclusion?.toLowerCase() })),
      }))
      .map((p) => ({ ...p, red: guardsFailed(p.checks), sonar: p.checks.some((c) => c.name === "SonarCloud" && c.conclusion === "failure") }))
      .filter((p) => p.scanned || p.red || p.sonar);
  }
  log(`## GEL pull request findings${apply && !one ? "" : " (dry run)"}: ${list.length} pull request(s) with scanner comments or failed guards`);
  let pushed = 0;
  const optedIn = (repo) => { try { api(`repos/${repo}/contents/.github/workflows/gel-fix.yml`); return true; } catch { return false; } };
  for (const { repo, number, scanned, red, sonar } of list) {
    if (pushed >= max) break;
    try {
      const pr = api(`repos/${repo}/pulls/${number}`);
      if (!one && !mine(pr)) continue;
      const push = apply && !one;
      const r = scanned ? fixOne({ api, git, remote, pr, repo, push, signoff }) : null;
      // a branch the line fixes just moved is checked again first
      if (red && !(push && r?.files.length) && !optedIn(repo)) {
        const g = guardFix({ api, git, remote, pr, repo, push });
        if (g.files.length) { pushed++; log(`- ${repo}#${number}: ${push ? "pushed" : "would push"} guard fixes in ${g.files.join(", ")}`); }
        else log(`- ${repo}#${number}: guards left, ${g.why}`);
      }
      if (sonar && !(push && r?.files.length) && rescan({ api, post, repo, pr, push, signoff })) log(`- ${repo}#${number}: ${push ? "added" : "would add"} an empty commit, the SonarCloud check is behind its alerts`);
      if (!r) continue;
      if (r.files.length) { pushed++; log(`- ${repo}#${number}: ${apply && !one ? "rewrote" : "would rewrite"} alert(s) ${r.fixed.map((n) => `#${n}`).join(", ")} in ${r.files.length} file(s)`); }
      for (const l of r.left) log(`- ${repo}#${number}: alert #${l.number} left, ${l.why}`);
    } catch (e) { log(`- ${repo}#${number}: ${firstLine(e)}`); }
  }
}

if (import.meta.url === `file://${process.argv[1]}`) main(process.argv.slice(2));
