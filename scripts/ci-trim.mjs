#!/usr/bin/env node
// Two CI cuts in every repo of --org (default flisk-sh), from one PR per repo on the branch gel/ci-trim (ADR 0015):
// - a workflow that calls the shared tests, CodeQL or dependency review from flisk-sh/.github skips a PR whose files are
//   only GEL's own (paths-ignore), unless a check that workflow reports (or CodeQL merge protection) is required on the default branch;
// - a workflow that runs on pull_request and has no concurrency group gets one per PR, with cancel-in-progress.
// Dry run unless --apply: it then lists every pull_request workflow and why it is left alone, which is the fleet audit.
// --only a,b limits the repos. --max N (default 25, "all" for no cap) limits the PRs one run opens or moves.
// The text change is lib/ci-trim.mjs. Each PR is merged by GEL's merge job once every check passed (lib/fleet-pr.mjs).
import { concurrencyReason, ensureConcurrency, ensureGelSkip, expandInlineOn, gelSkipReason, requiredBlocksSkip } from "../lib/ci-trim.mjs";
import { parseMax } from "../lib/bump-pin.mjs";
import { fleetGh, makeSettle, heldByHand, fleetCarrying, yieldToFleet } from "../lib/fleet-pr.mjs";

const { gh, api, post, firstLine, notFound, read, apply, me, signoff, org, only, max } = fleetGh(process.argv.slice(2), parseMax);
const BRANCH = "gel/ci-trim";
const workflows = (repo, ref) => {
  try { return api(`repos/${repo}/contents/.github/workflows?ref=${ref}`).filter((f) => f.type === "file" && /\.ya?ml$/.test(f.name)).map((f) => f.path); }
  catch (e) { if (notFound(e)) return []; throw e; }
};
// Required check names on the default branch, from rulesets and branch protection, with code scanning merge protection. Unreadable protection counts as none.
const required = (repo, base) => {
  const names = [];
  try {
    for (const r of api(`repos/${repo}/rules/branches/${base}`)) {
      if (r.type === "required_status_checks") names.push(...r.parameters.required_status_checks.map((c) => c.context));
      // code scanning merge protection waits for a CodeQL result that a skipped run never uploads
      if (r.type === "code_scanning") names.push(`code scanning (${(r.parameters?.code_scanning_tools ?? []).map((t) => t.tool).join(", ")})`);
    }
  }
  catch (e) {
    // a private repo on the free plan has no rules API (403): its required checks are unknown, so the skip stays out
    if (/HTTP 403|Upgrade to GitHub Pro/.test(String(e.stderr ?? e.message))) return null;
    if (!notFound(e)) throw e;
  }
  try { names.push(...(api(`repos/${repo}/branches/${base}/protection/required_status_checks`).contexts ?? [])); } catch { /* none or not readable */ }
  return [...new Set(names)];
};

const title = "ci(gel): skip GEL-only PRs in the shared CI, cancel superseded PR runs";
const bodyFor = (skip, conc) => `Two cuts to the Actions minutes this repo spends ([flisk-sh/gel ADR 0015](https://github.com/flisk-sh/gel/blob/main/docs/adr/0015-ci-minutes-are-spent-in-batches.md)). Each job bills at least one minute.\n${skip.length ? `\n**A PR that only moves GEL's files skips the shared CI.** In ${skip.map((p) => `\`${p}\``).join(", ")}, \`pull_request\` gains \`paths-ignore\` for \`.github/workflows/gel*.yml\`, \`.github/workflows/endowment.yml\` and \`docs/gel.json\`. A pin bump or another GEL fleet PR then runs the required \`gel / GEL guards\` check and no tests, CodeQL or dependency review, which cannot find anything in those files. Any other file in the PR runs everything as before.\n` : ""}${conc.length ? `\n**A new push to a PR stops the run for the commit before it.** ${conc.map((p) => `\`${p}\``).join(", ")} gain${conc.length === 1 ? "s" : ""} \`concurrency\` keyed on the workflow, the event and the PR number, with \`cancel-in-progress: true\`. A push to the default branch, a schedule or a manual run gets a group of its own and is never cancelled.\n` : ""}\nOpened by \`scripts/ci-trim.mjs\` (the Trim CI workflow in flisk-sh/gel), which runs daily on every repo. A later run moves this PR forward instead of opening another.`;

const tally = { fleet: 0, pr: 0, moved: 0, done: 0, none: 0, waiting: 0, left: 0, capped: 0, fail: 0 };
const audit = { conc: 0, missing: 0, leftConc: [], skip: 0, leftSkip: [] };
const settle = makeSettle({ gh, tally });

const repos = JSON.parse(gh("repo", "list", org, "--limit", "400", "--no-archived", "--json", "name,defaultBranchRef,isFork"))
  .filter((r) => r.defaultBranchRef?.name && !r.isFork && (!only || only.includes(r.name)));
let touched = 0;

for (const r of repos) {
  const repo = `${org}/${r.name}`;
  const base = r.defaultBranchRef.name;
  if (touched >= max) { tally.capped++; continue; }
  try {
    // the Fleet job (scripts/fleet.mjs) carries this change on gel/fleet: this job leaves the repo to it
    const fleetUrl = fleetCarrying(gh, api, repo, title);
    if (fleetUrl) { yieldToFleet({ gh, api, repo, branch: BRANCH, fleetUrl, login: me?.login, title, apply }); tally.fleet++; continue; }
    const files = new Map();
    const skip = [], conc = [];
    let requiredChecks;
    let prWorkflows = 0;
    for (const path of workflows(repo, base)) {
      const text = read(repo, path, base);
      if (text == null) continue;
      // a one-line on: is written as a block only when one of the cuts below then applies
      let next = expandInlineOn(text) ?? text;
      const expanded = next;
      if (!gelSkipReason(next)) {
        const blockedByRequired = requiredBlocksSkip(requiredChecks ??= required(repo, base), next);
        if (blockedByRequired) audit.leftSkip.push(`${repo} ${path}: ${blockedByRequired}`);
        else { const out = ensureGelSkip(next); if (out != null) { next = out; skip.push(path); } else audit.skip++; }
      }
      const why = concurrencyReason(next);
      if (why !== "does not run on pull_request") prWorkflows++;
      if (why === "has a concurrency group") audit.conc++;
      else if (why == null) { audit.missing++; next = ensureConcurrency(next); conc.push(path); }
      else if (why !== "does not run on pull_request") audit.leftConc.push(`${repo} ${path}: ${why}`);
      if (next !== text && next !== expanded) files.set(path, next);
    }
    if (!prWorkflows) { tally.none++; continue; }
    const changes = [...files].map(([path, content]) => ({ path, content }));
    const [pr] = apply ? JSON.parse(gh("pr", "list", "-R", repo, "--head", BRANCH, "--state", "open", "--json", "url")) : [];
    if (!changes.length) {
      if (pr) { gh("pr", "close", pr.url, "--delete-branch", "--comment", `Every workflow on ${base} already has both cuts.`); console.log(`close ${repo} ${pr.url} (already done)`); }
      tally.done++; continue;
    }
    // a PR whose branch already holds these exact files only needs merging
    if (pr && changes.every((c) => read(repo, c.path, BRANCH) === c.content)) { console.log(`have  ${repo} ${pr.url}`); settle(repo, base, pr.url); continue; }
    if (pr && heldByHand(api, repo, pr.url, me.login, title)) { console.log(`left  ${repo} ${pr.url} has commits this job did not make, not overwritten`); tally.left++; continue; }
    touched++;
    if (!apply) { console.log(`would ${repo}${skip.length ? ` skip GEL-only PRs in ${skip.join(", ")}` : ""}${conc.length ? ` concurrency in ${conc.join(", ")}` : ""}`); continue; }

    const head = api(`repos/${repo}/git/ref/heads/${base}`).object.sha;
    const baseTree = api(`repos/${repo}/git/commits/${head}`).tree.sha;
    const tree = post(`repos/${repo}/git/trees`, { base_tree: baseTree, tree: changes.map((c) => ({ path: c.path, mode: "100644", type: "blob", content: c.content })) }).sha;
    const commit = post(`repos/${repo}/git/commits`, { message: `${title}\n\n${signoff}`, tree, parents: [head] }).sha;
    try { post(`repos/${repo}/git/refs`, { ref: `refs/heads/${BRANCH}`, sha: commit }); }
    catch { post(`repos/${repo}/git/refs/heads/${BRANCH}`, { sha: commit, force: true }, "PATCH"); }
    let url;
    if (pr) { gh("pr", "edit", pr.url, "--title", title, "--body", bodyFor(skip, conc)); url = pr.url; tally.moved++; console.log(`moved ${repo} ${url}`); }
    else { url = gh("pr", "create", "-R", repo, "--base", base, "--head", BRANCH, "--title", title, "--body", bodyFor(skip, conc)).trim(); tally.pr++; console.log(`pr    ${repo} ${url}`); }
    settle(repo, base, url);
  } catch (e) { tally.fail++; console.log(`FAIL  ${repo} ${firstLine(e)}`); }
}

if (audit.leftConc.length || audit.leftSkip.length) console.log(`\nleft to a person:\n${[...audit.leftConc, ...audit.leftSkip].map((l) => `  ${l}`).join("\n")}`);
if (tally.capped) console.log(`\n--max ${max} reached: ${tally.capped} repos left for the next run`);
console.log(`\naudit: ${audit.conc} pull_request workflows have a concurrency group, ${audit.missing} get one, ${audit.leftConc.length} left to a person; ${audit.skip} shared-CI workflows already skip GEL-only PRs, ${audit.leftSkip.length} cannot (required checks)`);
console.log(`ci-trim: ${tally.fleet} left to gel/fleet, ${tally.pr} opened, ${tally.moved} moved, ${tally.done} already done, ${tally.none} without a pull_request workflow, ${tally.waiting} left to the merge job, ${tally.left} left to a person, ${tally.capped} capped, ${tally.fail} failed${apply ? "" : " (dry run, pass --apply)"}`);
if (tally.fail) process.exit(1);
