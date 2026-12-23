#!/usr/bin/env node
// Fix what the scanners posted on open claude/* pull requests, before the merge job looks at them (ADR 0029, lib/pr-findings.mjs).
//   node scripts/pr-findings.mjs [--apply] [--org flisk-sh] [--only repo,repo] [--pr repo#N] [--max 10]
// Without --apply it says what it would push. --pr looks at one pull request, merged or closed ones too (dry run only).
// GH_TOKEN needs code scanning alerts: read, contents and pull requests: write. GEL_PAUSE=1 stops it. No repository code runs.
import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CO_AUTHOR } from "../lib/credit.mjs";
import { orgGh } from "../lib/org-pr.mjs";
import { MARK, message, mine, plan, rewrite } from "../lib/pr-findings.mjs";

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

function main(argv) {
  const g = orgGh(argv, (v) => Number(v ?? 10));
  const { api, gh, apply, opt, org, only, max, signoff, firstLine } = g;
  const log = (s) => { console.log(s); if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${s}\n`); };
  const git = gitWith(process.env.GH_TOKEN || gh("auth", "token").trim());
  const remote = (repo) => `https://github.com/${repo}.git`;
  const one = opt("pr");
  let list;
  if (one) {
    const [name, number] = one.split("#");
    list = [{ repo: `${org}/${name}`, number: Number(number) }];
  } else {
    // one search for the org, then only the pull requests a scanner said something on are read
    const q = `org:${org} is:pr is:open is:public draft:false archived:false`;
    const found = api("graphql", "-f", `q=${q}`, "-f", "query=query($q:String!){search(query:$q,type:ISSUE,first:100){nodes{...on PullRequest{number headRefName isCrossRepository repository{nameWithOwner} reviewThreads(last:50){nodes{isResolved isOutdated comments(first:1){nodes{author{login}}}}}}}}}");
    list = found.data.search.nodes
      .filter((p) => !p.isCrossRepository && p.headRefName?.startsWith("claude/") && (!only || only.includes(p.repository.nameWithOwner.split("/")[1])))
      .filter((p) => p.reviewThreads.nodes.some((t) => !t.isResolved && !t.isOutdated && t.comments.nodes[0]?.author?.login === "github-advanced-security"))
      .map((p) => ({ repo: p.repository.nameWithOwner, number: p.number }));
  }
  log(`## GEL pull request findings${apply && !one ? "" : " (dry run)"}: ${list.length} pull request(s) with open scanner comments`);
  let pushed = 0;
  for (const { repo, number } of list) {
    if (pushed >= max) break;
    try {
      const pr = api(`repos/${repo}/pulls/${number}`);
      if (!one && !mine(pr)) continue;
      const r = fixOne({ api, git, remote, pr, repo, push: apply && !one, signoff });
      if (!r) continue;
      if (r.files.length) { pushed++; log(`- ${repo}#${number}: ${apply && !one ? "rewrote" : "would rewrite"} alert(s) ${r.fixed.map((n) => `#${n}`).join(", ")} in ${r.files.length} file(s)`); }
      for (const l of r.left) log(`- ${repo}#${number}: alert #${l.number} left, ${l.why}`);
    } catch (e) { log(`- ${repo}#${number}: ${firstLine(e)}`); }
  }
}

if (import.meta.url === `file://${process.argv[1]}`) main(process.argv.slice(2));
