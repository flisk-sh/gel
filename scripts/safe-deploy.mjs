#!/usr/bin/env node
// Makes every Worker deploy in --org (default flisk-sh) check its live site and roll back when it broke it, through
// flisk-sh/.github/actions/safe-deploy. One PR per repo on the branch gel/safe-deploy. Dry run unless --apply.
// --only a,b limits the repos. --max N (default 25, "all" for no cap) limits the PRs one run opens or moves.
// A repo is left alone, with the reason in the log, when its deploy is not fully understood (lib/safe-deploy.mjs), its
// Wrangler config names no custom domain, or that address does not answer 200 today (a rollback could never fire there).
// A PR is merged by this or a later run once every check on it is green. It then checks that each repo's deploys still get
// through. One that does not gets an issue in <org>/gel that closes itself (lib/deploy-alarm.mjs), written with ISSUES_TOKEN.
// The run fails only on a fault of its own, and an alarm it could not write is one.
import { execFileSync } from "node:child_process";
import { readCheckRuns } from "../lib/check-runs.mjs";
import { findDeploy, siteUrl, ACTION } from "../lib/safe-deploy.mjs";
import { actionPin, repin, land, stuck, deployOutcome } from "../lib/safe-deploy-land.mjs";
import { deployAlarms, deployState, openDeployAlarms, PRIVATE, writeDeployAlarms } from "../lib/deploy-alarm.mjs";
import { askAgain } from "../lib/stale-pr.mjs";
import { readinessLines } from "../lib/pr-body.mjs";
import { skipReason } from "../lib/deploy-event.mjs";
import { parseMax, canMergeGreen } from "../lib/bump-pin.mjs";
import { ghBin, orgGh, handMade, batchCarrying, yieldToBatch } from "../lib/org-pr.mjs";

const { gh, api, post, firstLine, notFound, read, apply, me, signoff, org, only, max } = orgGh(process.argv.slice(2), parseMax);
const BRANCH = "gel/safe-deploy";
const workflows = (repo, ref) => {
  try { return api(`repos/${repo}/contents/.github/workflows?ref=${ref}`).filter((f) => f.type === "file" && /\.ya?ml$/.test(f.name)).map((f) => f.path); }
  catch (e) { if (notFound(e)) return []; throw e; }
};
const config = (repo, ref, directory) => {
  for (const name of ["wrangler.toml", "wrangler.jsonc", "wrangler.json"]) {
    const text = read(repo, directory && directory !== "." ? `${directory.replace(/^\.\//, "")}/${name}` : name, ref);
    if (text != null) return text;
  }
  return null;
};
const answers = async (url) => {
  try {
    const res = await fetch(url, { redirect: "manual", headers: { "user-agent": "flisk-safe-deploy" }, signal: AbortSignal.timeout(20_000) });
    return res.status === 200 && !res.headers.get("cf-mitigated") ? "" : `${url} answers ${res.status}`;
  } catch (e) { return `${url} does not answer (${String(e.message).replace(/[\r\n]+/g, " ")})`; }
};

const title = "ci(gel): roll a deploy back by itself when it breaks the site";
const bodyFor = (changes) => `The deploy now goes through [\`${ACTION}\`](https://github.com/flisk-sh/.github/blob/main/docs/adr/0001-release-and-rollback.md): it checks the live site, deploys, checks again and rolls the Worker back when the site worked before and is broken after. Nobody has to notice or run anything.\n\n${changes.map((c) => (c.url ? `- \`${c.path}\` checks ${c.url}` : `- \`${c.path}\`: the action is pinned to its current commit`)).join("\n")}\n\nThe deploy commands are unchanged. Rollback returns the Worker only, not D1, KV or R2 data. To check more than the front page, give the step a \`checks\` input. To opt out, add a \`# safe-deploy: off\` comment to the workflow.\n\nOpened by \`scripts/safe-deploy.mjs\` (the Ensure safe deploy workflow in flisk-sh/gel), which runs daily on every repo.\n\n${readinessLines("mechanical CI change by GEL", "GEL opens this only for a deploy it fully understands, and only where each checked address answered 200.")}`;

// The newest commit that changed the action or its script: only such a change moves the pins.
const actionSha = ["actions/safe-deploy", "scripts/safe-deploy.mjs"]
  .map((path) => api(`repos/${org}/.github/commits?path=${path}&per_page=1`)[0])
  .sort((a, b) => a.commit.committer.date.localeCompare(b.commit.committer.date))
  .at(-1).sha;
const pin = actionPin(actionSha, api(`repos/${org}/.github/releases/latest`).tag_name, api(`repos/${org}/.github/commits?per_page=100`));

const tally = { batch: 0, pr: 0, moved: 0, done: 0, none: 0, left: 0, merged: 0, waiting: 0, held: 0, capped: 0, stuck: 0, fail: 0 };
const settle = (repo, prUrl) => {
  const { state, why } = land({ gh, api, green: canMergeGreen, repo, prUrl });
  tally[state]++;
  console.log(`${state.padEnd(5)} ${repo} ${prUrl} ${why}`.trimEnd());
};
const failedChecks = (repo, ref) => [...new Set(readCheckRuns(api, repo, ref).filter((c) => c.conclusion === "failure").map((c) => c.name))];
const lastRun = (repo, path, ref) => api(`repos/${repo}/actions/workflows/${path.split("/").pop()}/runs?branch=${ref}&status=completed&per_page=1`).workflow_runs?.[0];

const repos = JSON.parse(gh("repo", "list", org, "--limit", "400", "--no-archived", "--json", "name,defaultBranchRef,isFork,isPrivate"))
  .filter((r) => r.defaultBranchRef?.name && !r.isFork && r.name !== ".github" && (!only || only.includes(r.name)));
const home = `${org}/gel`;
const issuesGh = (a) => execFileSync(ghBin(), a, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, GH_TOKEN: process.env.ISSUES_TOKEN || process.env.GH_TOKEN } });
let alarmed = []; // the repos with an open alarm; when they cannot be read, the alarms step below says so
try { alarmed = openDeployAlarms(issuesGh, home); } catch { /* reported below */ }
const seen = []; // the repos read to the end, for the alarms
let touched = 0;

for (const r of repos) {
  const repo = `${org}/${r.name}`;
  const base = r.defaultBranchRef.name;
  if (touched >= max) { tally.capped++; continue; }
  try {
    const changes = [];
    const left = [];
    const states = [], whys = [];
    let done = 0;
    for (const path of workflows(repo, base)) {
      const text = read(repo, path, base);
      if (text == null || skipReason(text)) continue;
      const deploy = findDeploy(text);
      if (deploy === null) {
        const next = repin(text, pin);
        if (next !== null) { changes.push({ path, content: next }); states.push("unknown"); continue; }
        done++;
        const run = lastRun(repo, path, base);
        const then = run && run.conclusion !== "success" ? read(repo, path, run.head_sha) ?? "" : undefined;
        // A failed run may have deployed all the same, or had nothing to deploy, and a green one that skipped the deploy proves
        // nothing: the deploy's own job says which. A green run is asked only where an alarm is open, to save the calls.
        const ask = run?.conclusion === "failure" || (run?.conclusion === "success" && alarmed.includes(r.isPrivate ? PRIVATE : repo));
        const outcome = ask ? deployOutcome(then ?? read(repo, path, run.head_sha) ?? "", api(`repos/${repo}/actions/runs/${run.id}/jobs?per_page=100`).jobs) : null;
        const why = stuck(run, failedChecks(repo, base), then, outcome);
        states.push(deployState(run, why, outcome));
        if (why) { whys.push(why); tally.stuck++; console.log(`stuck ${repo} ${why}`); }
        continue;
      }
      if (deploy.skip) { left.push(`${path}: ${deploy.skip}`); continue; }
      const wrangler = config(repo, base, deploy.directory);
      const url = wrangler && siteUrl(wrangler);
      const why = !url ? "its Wrangler config names no custom domain" : await answers(url);
      if (why) { left.push(`${path}: ${why}`); continue; }
      changes.push({ path, url, content: repin(deploy.apply(url), pin) });
      states.push("unknown"); // it does not use the action yet
    }
    seen.push({ repo, isPrivate: r.isPrivate, states, why: whys });
    for (const why of left) console.log(`left  ${repo} ${why}`);
    tally.left += left.length;
    const [pr] = apply ? JSON.parse(gh("pr", "list", "-R", repo, "--head", BRANCH, "--state", "open", "--json", "url,number,latestReviews")) : [];
    if (!changes.length) {
      if (done) tally.done++; else tally.none++;
      continue;
    }
    // the batch job (scripts/batch.mjs) carries this change on gel/batch: this job leaves the repo to it. Asked only here, so
    // the check above that deploys still get through runs on every repo.
    const batchUrl = batchCarrying(gh, api, repo, title);
    if (batchUrl) { yieldToBatch({ gh, api, repo, branch: BRANCH, batchUrl, login: me?.login, title, apply }); tally.batch++; continue; }
    if (pr && changes.every((c) => read(repo, c.path, BRANCH) === c.content)) { console.log(`have  ${repo} ${pr.url}`); settle(repo, pr.url); continue; }
    if (pr && handMade(api(`repos/${repo}/pulls/${pr.number}/commits?per_page=100`), me.login, title)) { console.log(`left  ${repo} ${pr.url} has commits this job did not make, not overwritten`); tally.left++; continue; }
    touched++;
    if (!apply) { console.log(`would ${repo} ${changes.map((c) => `${c.path} → ${c.url ?? "new pin"}`).join(", ")}`); continue; }

    const head = api(`repos/${repo}/git/ref/heads/${base}`).object.sha;
    const baseTree = api(`repos/${repo}/git/commits/${head}`).tree.sha;
    const tree = post(`repos/${repo}/git/trees`, { base_tree: baseTree, tree: changes.map((c) => ({ path: c.path, mode: "100644", type: "blob", content: c.content })) }).sha;
    const commit = post(`repos/${repo}/git/commits`, { message: `${title}\n\n${signoff}`, tree, parents: [head] }).sha;
    try { post(`repos/${repo}/git/refs`, { ref: `refs/heads/${BRANCH}`, sha: commit }); }
    catch { post(`repos/${repo}/git/refs/heads/${BRANCH}`, { sha: commit, force: true }, "PATCH"); }
    let url;
    if (pr) { gh("pr", "edit", pr.url, "--title", title, "--body", bodyFor(changes)); url = pr.url; tally.moved++; console.log(`moved ${repo} ${url}`); console.log(`      ${askAgain((a) => gh(...a), repo, url, pr)}`); }
    else { url = gh("pr", "create", "-R", repo, "--base", base, "--head", BRANCH, "--title", title, "--body", bodyFor(changes)).trim(); tally.pr++; console.log(`pr    ${repo} ${url}`); }
    settle(repo, url);
  } catch (e) { tally.fail++; console.log(`FAIL  ${repo} ${firstLine(e)}`); }
}

const { GITHUB_SERVER_URL, GITHUB_REPOSITORY, GITHUB_RUN_ID } = process.env;
try {
  const all = only ? null : repos.map((r) => ({ repo: `${org}/${r.name}`, isPrivate: r.isPrivate }));
  const plan = deployAlarms({ seen, open: openDeployAlarms(issuesGh, home), all });
  if (apply) tally.fail += writeDeployAlarms({ gh: issuesGh, home, plan, runUrl: GITHUB_RUN_ID && `${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}/actions/runs/${GITHUB_RUN_ID}` });
  else for (const k of ["raise", "close"]) for (const x of plan[k]) console.log(`would ${k} the alarm for ${x.repo}`);
} catch (e) { tally.fail++; console.log(`FAIL  the alarms in ${home} could not be read: ${firstLine(e)}`); }

if (tally.capped) console.log(`\n--max ${max} reached: ${tally.capped} repos left for the next run`);
console.log(`\nsafe deploy: ${tally.batch} left to gel/batch, ${tally.pr} opened, ${tally.moved} moved, ${tally.done} already done, ${tally.left} deploys left to a person, ${tally.none} without one, ${tally.merged} merged, ${tally.waiting} waiting for green, ${tally.held} held by branch rules, ${tally.stuck} with stuck deploys, ${tally.capped} capped, ${tally.fail} failed${apply ? "" : " (dry run, pass --apply)"}`);
if (tally.fail) process.exit(1);
