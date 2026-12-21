#!/usr/bin/env node
// Makes the reviewers team (--team, default @flisk-sh/reviewers) a code owner of every public, non-archived repo in --org
// (default flisk-sh) that runs GEL (.github/workflows/gel.yml on its default branch), so GitHub asks the team, and emails its
// members, to review each new pull request. One PR per repo on the branch gel/codeowners. Dry run unless --apply.
// --only a,b limits the repos. --max N (default 25, "all" for no cap) limits the PRs one run opens or moves.
// The text change is lib/codeowners.mjs: the file GitHub reads gets the team on every rule that names owners, and a `*` rule.
// A repo where the team has no write access is skipped: GitHub ignores a code owner without write access. The script cannot
// read team permissions with the App token, so it asks GitHub's own CODEOWNERS check about the new file, on a commit no branch
// points to (no push event, no CI). Granting the team access stays a person's choice; the next run picks the repo up.
// GEL's merge job merges each PR once every check on it passed (lib/org-pr.mjs).
import { ensureTeam, pickPath, teamRejected, CODEOWNERS_PATHS, DEFAULT_TEAM } from "../lib/codeowners.mjs";
import { parseMax } from "../lib/bump-pin.mjs";
import { orgGh, makeSettle, heldByHand, batchCarrying, yieldToBatch } from "../lib/org-pr.mjs";

const { opt, gh, api, post, firstLine, notFound, read, apply, me, signoff, org, only, max } = orgGh(process.argv.slice(2), parseMax);
const team = opt("team") ?? DEFAULT_TEAM;
const BRANCH = "gel/codeowners";

const title = `chore(gel): ask ${team} to review every PR`;
const bodyFor = (path) => `Makes \`${team}\` a code owner in \`${path}\`, so GitHub asks the team to review each new pull request and its members get the email. Every rule that names owners gets the team, because in CODEOWNERS the last matching line wins. Rules with no owners are left alone.\n\nThis only requests reviews: an approval is required only where this repo's ruleset turns on "Require review from Code Owners".\n\nOpened by \`scripts/codeowners.mjs\` (the Ensure reviewers CODEOWNERS workflow in flisk-sh/gel), which runs daily on every public repo that runs GEL. A later run moves this PR forward instead of opening another.`;

const tally = { batch: 0, pr: 0, moved: 0, done: 0, noAccess: 0, waiting: 0, left: 0, capped: 0, fail: 0 };
const noAccess = [];
const settle = makeSettle({ gh, tally });

const repos = JSON.parse(gh("repo", "list", org, "--limit", "400", "--no-archived", "--visibility", "public", "--json", "name,defaultBranchRef"))
  .filter((r) => r.defaultBranchRef?.name && (!only || only.includes(r.name)));
let touched = 0;

for (const r of repos) {
  const repo = `${org}/${r.name}`;
  const base = r.defaultBranchRef.name;
  if (touched >= max) { tally.capped++; continue; }
  try {
    if (read(repo, ".github/workflows/gel.yml", base) == null) continue; // not a GEL repo
    // the batch job (scripts/batch.mjs) carries this change on gel/batch: this job leaves the repo to it
    const batchUrl = batchCarrying(gh, api, repo, title);
    if (batchUrl) { yieldToBatch({ gh, api, repo, branch: BRANCH, batchUrl, login: me?.login, title, apply }); tally.batch++; continue; }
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
    if (pr && heldByHand(api, repo, pr.url, me.login, title)) { console.log(`left  ${repo} ${pr.url} has commits this job did not make, not overwritten`); tally.left++; continue; }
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
console.log(`\n${team}: ${tally.batch} left to gel/batch, ${tally.pr} opened, ${tally.moved} moved, ${tally.done} already done, ${tally.noAccess} without team access, ${tally.waiting} left to the merge job, ${tally.left} left to a person, ${tally.capped} capped, ${tally.fail} failed${apply ? "" : " (dry run, pass --apply)"}`);
if (tally.fail) process.exit(1);
