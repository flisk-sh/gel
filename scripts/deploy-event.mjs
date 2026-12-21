#!/usr/bin/env node
// Makes every deploy workflow in --org (default flisk-sh) run when flisk-sh/secrets stores a new CLOUDFLARE_API_TOKEN.
// After it stores one, the rotator sends the repo repository_dispatch deploy-token-rotated and waits for the deploy; a red
// deploy turns the rotation red (flisk-sh/secrets ADR-0028). A workflow without the event proves nothing, so this adds it:
// one PR per repo on the branch gel/deploy-event, with every deploy workflow in it. Dry run unless --apply.
// --only a,b limits the repos. --max N (default 25, "all" for no cap) limits the PRs one run opens or moves.
// The text change is lib/deploy-event.mjs. Each PR is merged by GEL's merge job once every check
// passed (lib/org-pr.mjs).
import { ensureDeployEvent, skipReason, testsEventInShell, EVENT } from "../lib/deploy-event.mjs";
import { parseMax } from "../lib/bump-pin.mjs";
import { orgGh, makeSettle, heldByHand, batchCarrying, yieldToBatch } from "../lib/org-pr.mjs";

const { gh, api, post, firstLine, notFound, read, apply, me, signoff, org, only, max } = orgGh(process.argv.slice(2), parseMax);
const BRANCH = "gel/deploy-event";
const workflows = (repo, ref) => {
  try { return api(`repos/${repo}/contents/.github/workflows?ref=${ref}`).filter((f) => f.type === "file" && /\.ya?ml$/.test(f.name)).map((f) => f.path); }
  catch (e) { if (notFound(e)) return []; throw e; }
};

const title = "ci(gel): deploy when flisk-sh/secrets stores a new token";
const bodyFor = (paths, shell) => `After it stores a new \`CLOUDFLARE_API_TOKEN\`, flisk-sh/secrets sends this repo \`repository_dispatch\` \`${EVENT}\` and waits for the deploy. A red deploy turns the rotation red, so a token with a missing permission shows up within minutes instead of at the next push ([ADR-0028](https://github.com/flisk-sh/secrets/blob/main/docs/adr/0028-a-new-token-starts-its-deploy.md)).\n\nIn ${paths.map((p) => `\`${p}\``).join(", ")}:\n\n- \`repository_dispatch: types: [${EVENT}]\` at the end of \`on:\`.\n- The event deploys the way a manual run does: each \`github.event_name == 'workflow_dispatch'\` condition also accepts it (\`'push'\` where there is no manual run).${shell.length ? `\n- Left as they are: the shell tests of the event name in ${shell.map((p) => `\`${p}\``).join(", ")}. The event takes the path a push takes there, never the one of a manual run.` : ""}\n\nOpened by \`scripts/deploy-event.mjs\` (the Ensure deploy event workflow in flisk-sh/gel), which runs daily on every repo. A later run moves this PR forward instead of opening another.`;

const tally = { batch: 0, pr: 0, moved: 0, done: 0, none: 0, waiting: 0, left: 0, capped: 0, fail: 0 };
const settle = makeSettle({ gh, tally });

const repos = JSON.parse(gh("repo", "list", org, "--limit", "400", "--no-archived", "--json", "name,defaultBranchRef,isFork"))
  .filter((r) => r.defaultBranchRef?.name && !r.isFork && (!only || only.includes(r.name)));
let touched = 0;

for (const r of repos) {
  const repo = `${org}/${r.name}`;
  const base = r.defaultBranchRef.name;
  if (touched >= max) { tally.capped++; continue; }
  try {
    // the batch job (scripts/batch.mjs) carries this change on gel/batch: this job leaves the repo to it
    const batchUrl = batchCarrying(gh, api, repo, title);
    if (batchUrl) { yieldToBatch({ gh, api, repo, branch: BRANCH, batchUrl, login: me?.login, title, apply }); tally.batch++; continue; }
    const changes = [];
    const shell = [];
    let deploys = 0;
    for (const path of workflows(repo, base)) {
      const text = read(repo, path, base);
      if (text == null || skipReason(text)) continue;
      deploys++;
      const next = ensureDeployEvent(text);
      if (next == null) continue;
      changes.push({ path, content: next });
      if (testsEventInShell(text)) shell.push(path);
    }
    if (!deploys) { tally.none++; continue; }
    const [pr] = apply ? JSON.parse(gh("pr", "list", "-R", repo, "--head", BRANCH, "--state", "open", "--json", "url")) : [];
    if (!changes.length) {
      if (pr) { gh("pr", "close", pr.url, "--delete-branch", "--comment", `Every deploy workflow on ${base} already runs on ${EVENT}.`); console.log(`close ${repo} ${pr.url} (already done)`); }
      tally.done++; continue;
    }
    // a PR whose branch already holds these exact files only needs merging
    if (pr && changes.every((c) => read(repo, c.path, BRANCH) === c.content)) { console.log(`have  ${repo} ${pr.url}`); settle(repo, base, pr.url); continue; }
    if (pr && heldByHand(api, repo, pr.url, me.login, title)) { console.log(`left  ${repo} ${pr.url} has commits this job did not make, not overwritten`); tally.left++; continue; }
    touched++;
    if (!apply) { console.log(`would ${repo} ${changes.map((c) => c.path).join(", ")}${shell.length ? ` (shell event tests kept in ${shell.join(", ")})` : ""}`); continue; }

    const head = api(`repos/${repo}/git/ref/heads/${base}`).object.sha;
    const baseTree = api(`repos/${repo}/git/commits/${head}`).tree.sha;
    const tree = post(`repos/${repo}/git/trees`, { base_tree: baseTree, tree: changes.map((c) => ({ path: c.path, mode: "100644", type: "blob", content: c.content })) }).sha;
    const commit = post(`repos/${repo}/git/commits`, { message: `${title}\n\n${signoff}`, tree, parents: [head] }).sha;
    try { post(`repos/${repo}/git/refs`, { ref: `refs/heads/${BRANCH}`, sha: commit }); }
    catch { post(`repos/${repo}/git/refs/heads/${BRANCH}`, { sha: commit, force: true }, "PATCH"); }
    const paths = changes.map((c) => c.path);
    let url;
    if (pr) { gh("pr", "edit", pr.url, "--title", title, "--body", bodyFor(paths, shell)); url = pr.url; tally.moved++; console.log(`moved ${repo} ${url}`); }
    else { url = gh("pr", "create", "-R", repo, "--base", base, "--head", BRANCH, "--title", title, "--body", bodyFor(paths, shell)).trim(); tally.pr++; console.log(`pr    ${repo} ${url}`); }
    settle(repo, base, url);
  } catch (e) { tally.fail++; console.log(`FAIL  ${repo} ${firstLine(e)}`); }
}

if (tally.capped) console.log(`\n--max ${max} reached: ${tally.capped} repos left for the next run`);
console.log(`\n${EVENT}: ${tally.batch} left to gel/batch, ${tally.pr} opened, ${tally.moved} moved, ${tally.done} already done, ${tally.none} without a deploy workflow, ${tally.waiting} left to the merge job, ${tally.left} left to a person, ${tally.capped} capped, ${tally.fail} failed${apply ? "" : " (dry run, pass --apply)"}`);
if (tally.fail) process.exit(1);
