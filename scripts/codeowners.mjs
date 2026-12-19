#!/usr/bin/env node
// Makes the reviewers team (--team, default @flisk-sh/reviewers) a code owner of every public, non-archived repo in --org
// (default flisk-sh) that runs GEL (.github/workflows/gel.yml on its default branch), so GitHub asks the team, and emails its
// members, to review each new pull request. One PR per repo on the branch gel/codeowners. Dry run unless --apply.
// --only a,b limits the repos. --max N (default 25, "all" for no cap) limits the PRs one run opens or moves.
// The text change is lib/codeowners.mjs: the file GitHub reads gets the team on every rule that names owners, and a `*` rule.
// A repo where the team has no write access is skipped: GitHub ignores a code owner without write access. The script cannot
// read team permissions with the App token, so it asks GitHub's own CODEOWNERS check about the new file, on a commit no branch
// points to (no push event, no CI). Granting the team access stays a person's choice; the next run picks the repo up.
// Each PR gets squash auto-merge, or is merged by a later run once every check is green (lib/bump-pin.mjs helpers).
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { ensureTeam, pickPath, teamRejected, CODEOWNERS_PATHS, DEFAULT_TEAM } from "../lib/codeowners.mjs";
import { parseMax, canMergeGreen, autoMergeWithFallback } from "../lib/bump-pin.mjs";

const argv = process.argv.slice(2);
const opt = (k) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : undefined; };
const apply = argv.includes("--apply");
const org = opt("org") ?? "flisk-sh";
const team = opt("team") ?? DEFAULT_TEAM;
const only = opt("only")?.split(",").filter(Boolean);
const max = parseMax(opt("max"));
const BRANCH = "gel/codeowners";
const GH = process.env.GH_BIN || ["/usr/bin/gh", "/usr/local/bin/gh", "/opt/homebrew/bin/gh"].find((p) => existsSync(p));
if (!GH) { console.log("stop  gh not found in /usr/bin, /usr/local/bin or /opt/homebrew/bin (set GH_BIN)"); process.exit(1); }
const gh = (...a) => execFileSync(GH, a, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 26 });
const api = (...a) => JSON.parse(gh("api", ...a) || "null");
const post = (path, body, method = "POST") => JSON.parse(execFileSync(GH, ["api", "-X", method, path, "--input", "-"], { input: JSON.stringify(body), encoding: "utf8", stdio: ["pipe", "pipe", "pipe"], maxBuffer: 1 << 26 }));
const firstLine = (e) => String(e.stderr ?? e.message).split("\n")[0];
const notFound = (e) => /404|Not Found/.test(String(e.stderr ?? e.message));
const read = (repo, path, ref) => {
  try { return Buffer.from(api(`repos/${repo}/contents/${path}?ref=${ref}`).content, "base64").toString("utf8"); }
  catch (e) { if (notFound(e)) return null; throw e; } // only "not found" means no file: never write over one we could not read
};

if (["1", "true", "on", "yes"].includes(String(process.env.GEL_PAUSE ?? "").toLowerCase())) { console.log("GEL_PAUSE is set: nothing to do"); process.exit(0); }

const me = apply ? (process.env.GEL_BOT_LOGIN ? api(`users/${encodeURIComponent(process.env.GEL_BOT_LOGIN)}`) : api("user")) : null;
const signoff = me ? `Signed-off-by: ${me.name || me.login} <${me.id}+${me.login}@users.noreply.github.com>` : "";
const title = `chore(gel): ask ${team} to review every PR`;
const bodyFor = (path) => `Makes \`${team}\` a code owner in \`${path}\`, so GitHub asks the team to review each new pull request and its members get the email. Every rule that names owners gets the team, because in CODEOWNERS the last matching line wins. Rules with no owners are left alone.\n\nThis only requests reviews: an approval is required only where this repo's ruleset turns on "Require review from Code Owners".\n\nOpened by \`scripts/codeowners.mjs\` (the Ensure reviewers CODEOWNERS workflow in flisk-sh/gel), which runs daily on every public repo that runs GEL. A later run moves this PR forward instead of opening another.`;

const requiredCache = new Map();
const requiredChecks = (repo, base) => {
  const key = `${repo}@${base}`;
  if (!requiredCache.has(key)) {
    const names = new Set();
    try { for (const r of api(`repos/${repo}/rules/branches/${base}`)) for (const c of r.parameters?.required_status_checks ?? []) names.add(c.context); } catch { /* no rulesets */ }
    try { for (const c of api(`repos/${repo}/branches/${base}/protection/required_status_checks`).contexts ?? []) names.add(c); } catch { /* not protected */ }
    requiredCache.set(key, [...names]);
  }
  return requiredCache.get(key);
};
const mergeIfGreen = (prUrl, repo) => {
  const v = JSON.parse(gh("pr", "view", prUrl, "--json", "headRefOid,mergeStateStatus"));
  const runs = api(`repos/${repo}/commits/${v.headRefOid}/check-runs?per_page=100`).check_runs ?? [];
  if (!canMergeGreen(runs, v.mergeStateStatus)) return false;
  gh("pr", "merge", prUrl, "--squash", "--delete-branch");
  return true;
};
const tally = { pr: 0, moved: 0, done: 0, noAccess: 0, auto: 0, merged: 0, waiting: 0, manual: 0, capped: 0, fail: 0 };
const noAccess = [];
// auto-merge where the repo requires checks; where it requires none, auto-merge would land the PR before any check ran, so a
// later run merges it once every check is green
const settle = (repo, base, prUrl) => {
  if (!requiredChecks(repo, base).length) {
    if (mergeIfGreen(prUrl, repo)) { tally.merged++; console.log(`merge ${repo} (no required checks, all green)`); }
    else { tally.waiting++; console.log(`wait  ${repo} requires no checks: a later run merges it once its checks are green`); }
    return;
  }
  const { outcome, err } = autoMergeWithFallback({
    attempt: () => { try { gh("pr", "merge", prUrl, "--auto", "--squash"); return ""; } catch (e) { return firstLine(e); } },
    enableSetting: () => { post(`repos/${repo}`, { allow_auto_merge: true }, "PATCH"); console.log(`set   ${repo} allow_auto_merge on`); },
    mergeGreen: () => mergeIfGreen(prUrl, repo),
  });
  if (outcome === "merged-green") { tally.merged++; console.log(`merge ${repo} (auto-merge unavailable, every check green)`); }
  else if (outcome === "manual") { tally.manual++; console.log(`manual ${repo} auto-merge not on, not mergeable yet: ${err}`); }
  else { tally.auto++; console.log(`auto  ${repo} merges when its checks pass`); }
};

const repos = JSON.parse(gh("repo", "list", org, "--limit", "400", "--no-archived", "--visibility", "public", "--json", "name,defaultBranchRef"))
  .filter((r) => r.defaultBranchRef?.name && (!only || only.includes(r.name)));
let touched = 0;

for (const r of repos) {
  const repo = `${org}/${r.name}`;
  const base = r.defaultBranchRef.name;
  if (touched >= max) { tally.capped++; continue; }
  try {
    if (read(repo, ".github/workflows/gel.yml", base) == null) continue; // not a GEL repo
    const existing = Object.fromEntries(CODEOWNERS_PATHS.map((p) => [p, read(repo, p, base)]));
    const path = pickPath(existing);
    const next = ensureTeam(existing[path], team);
    const [pr] = apply ? JSON.parse(gh("pr", "list", "-R", repo, "--head", BRANCH, "--state", "open", "--json", "url")) : [];
    if (next == null) {
      // already on the default branch; a leftover PR from an earlier run has nothing to add
      if (pr) { gh("pr", "close", pr.url, "--delete-branch", "--comment", `${team} is already a code owner on ${base}.`); console.log(`close ${repo} ${pr.url} (already done)`); }
      tally.done++; continue;
    }
    // a PR whose branch already holds this exact file only needs merging
    if (pr && read(repo, path, BRANCH) === next) { console.log(`have  ${repo} ${pr.url}`); settle(repo, base, pr.url); continue; }
    if (!apply) { console.log(`would ${repo} ${path}${existing[path] == null ? " (new file)" : ""} (team access is checked with --apply)`); touched++; continue; }

    const head = api(`repos/${repo}/git/ref/heads/${base}`).object.sha;
    const baseTree = api(`repos/${repo}/git/commits/${head}`).tree.sha;
    const tree = post(`repos/${repo}/git/trees`, { base_tree: baseTree, tree: [{ path, mode: "100644", type: "blob", content: next }] }).sha;
    const commit = post(`repos/${repo}/git/commits`, { message: `${title}\n\n${signoff}`, tree, parents: [head] }).sha;
    // ask GitHub's CODEOWNERS check about the commit before any branch points to it
    if (teamRejected(api(`repos/${repo}/codeowners/errors?ref=${commit}`).errors, team)) {
      tally.noAccess++; noAccess.push(r.name); console.log(`skip  ${repo} (${team} has no write access)`); continue;
    }
    touched++;
    try { post(`repos/${repo}/git/refs`, { ref: `refs/heads/${BRANCH}`, sha: commit }); }
    catch { post(`repos/${repo}/git/refs/heads/${BRANCH}`, { sha: commit, force: true }, "PATCH"); }
    let url;
    if (pr) { gh("pr", "edit", pr.url, "--title", title, "--body", bodyFor(path)); url = pr.url; tally.moved++; console.log(`moved ${repo} ${url}`); }
    else { url = gh("pr", "create", "-R", repo, "--base", base, "--head", BRANCH, "--title", title, "--body", bodyFor(path)).trim(); tally.pr++; console.log(`pr    ${repo} ${url}`); }
    settle(repo, base, url);
  } catch (e) { tally.fail++; console.log(`FAIL  ${repo} ${firstLine(e)}`); }
}

if (noAccess.length) console.log(`\n${team} has no write access in ${noAccess.length} GEL repos, so they were skipped:\n${noAccess.map((x) => `  ${x}`).join("\n")}`);
if (tally.capped) console.log(`\n--max ${max} reached: ${tally.capped} repos left for the next run`);
console.log(`\n${team}: ${tally.pr} opened, ${tally.moved} moved, ${tally.done} already done, ${tally.noAccess} without team access, ${tally.auto} on auto-merge, ${tally.merged} merged, ${tally.waiting} waiting for green, ${tally.manual} manual, ${tally.capped} capped, ${tally.fail} failed${apply ? "" : " (dry run, pass --apply)"}`);
if (tally.fail) process.exit(1);
