#!/usr/bin/env node
// One branch, gel/batch, and one PR per repo of --org (default flisk-sh) carrying every pending org change, one commit per
// producer, in one push: one CI wave instead of one per job (docs/batch-branch.md, ADR 0015 point 3).
// The producers are lib/batch/index.mjs; their interface is in lib/batch/plan.mjs. Each run rebuilds the branch from the
// default branch and force-pushes it only when the planned files differ from what it holds, or when it is red only because
// the default branch was and that one is green again. A branch with a commit no producer made is left alone. The merge job
// merges the PR (lib/merge-green.mjs): on the required checks alone when every producer in it is gelOnly, else once every
// check passed.
// Dry run unless --apply. --only a,b limits the repos, --only-producer a,b the producers (and runs them even when not due;
// what an open PR already carries is still planned with them, so a limited run never drops it),
// --max N (default 25, "all" for no cap) the PRs one run opens or moves. --sha and --wait are the pin producer's.
// GEL_PAUSE stops the run; GEL_BATCH_SKIP=<name>,<name> turns producers off.
import { readCheckRuns } from "../lib/check-runs.mjs";
import { changesRequested } from "../lib/reviews.mjs";
import { parseMax } from "../lib/bump-pin.mjs";
import { orgGh, makeSettle, heldByHand } from "../lib/org-pr.mjs";
import { PRODUCERS } from "../lib/batch/index.mjs";
import { titlesRe, madeBy, pickProducers, urgentFirst, inTurn, planRepo, finalFiles, sameFiles, comparedPaths, prTitle, prBody, readMarks, redChecks, suspects, noteRed, OUT_AFTER } from "../lib/batch/plan.mjs";
import { BUMP_BRANCH, newest } from "../lib/merge-green.mjs";
import { askAgain } from "../lib/stale-pr.mjs";
import { redBecauseOfBase, baseRepaired, withStoppedLegs } from "../lib/inherited-red.mjs";
import { heldAlarms } from "../lib/held.mjs";

const argv = process.argv.slice(2);
const { opt, gh, api, post, firstLine, notFound, read, apply, me, signoff, org, only, max } = orgGh(argv, parseMax);
const BRANCH = "gel/batch";
const flag = (k) => argv.includes(`--${k}`);
const onlyNames = opt("only-producer")?.split(",").filter(Boolean);
const skipNames = String(process.env.GEL_BATCH_SKIP ?? "").split(",").map((s) => s.trim()).filter(Boolean);
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const log = console.log;
const now = new Date();
const HAND = titlesRe(PRODUCERS);

// once per run: a producer whose setup fails is left out, the others still run. One that --only-producer leaves out is set
// up only when an open PR carries its commit.
const states = new Map();
const stopped = new Set();
const ready = async (p) => {
  if (stopped.has(p.name)) return false;
  if (states.has(p.name)) return true;
  try { states.set(p.name, p.setup ? await p.setup({ api, opt, flag, log, sleep, org }) : undefined); return true; }
  catch (e) { stopped.add(p.name); log(`stop  ${p.name}: ${firstLine(e)}`); return false; }
};
const enabled = PRODUCERS.filter((p) => !skipNames.includes(p.name));
const live = [];
for (const p of PRODUCERS) {
  if (!enabled.includes(p)) { log(`off   ${p.name}`); continue; }
  if (onlyNames?.length && !onlyNames.includes(p.name)) { log(`off   ${p.name} (planned only where an open PR carries it)`); continue; }
  if (await ready(p)) live.push(p);
}
if (!live.length) { log("no producer can run"); process.exit(1); }

// Required check names on the default branch, from rulesets and branch protection, with code scanning merge protection.
// null when a private repo on the free plan has no rules API (403): its required checks are unknown.
const requiredFor = (repo, base) => {
  const names = [];
  try {
    for (const r of api(`repos/${repo}/rules/branches/${base}`)) {
      if (r.type === "required_status_checks") names.push(...r.parameters.required_status_checks.map((c) => c.context));
      if (r.type === "code_scanning") names.push(`code scanning (${(r.parameters?.code_scanning_tools ?? []).map((t) => t.tool).join(", ")})`);
    }
  } catch (e) {
    if (/HTTP 403|Upgrade to GitHub Pro/.test(String(e.stderr ?? e.message))) return null;
    if (!notFound(e)) throw e;
  }
  try { names.push(...(api(`repos/${repo}/branches/${base}/protection/required_status_checks`).contexts ?? [])); } catch { /* none or not readable */ }
  return [...new Set(names)];
};
const once = (f) => { let v, done = false; return () => (done ? v : ((done = true), (v = f()))); };

// the newest check runs of a commit on the default branch; [] when they cannot be read, so an unknown never reads as "inherited"
const runsOf = (repo, sha) => { try { return newest(readCheckRuns(api, repo, sha)); } catch { return []; } };

const tally = { out: 0, pr: 0, moved: 0, have: 0, none: 0, closed: 0, left: 0, capped: 0, fail: 0, waiting: 0 };
const per = Object.fromEntries(enabled.map((p) => [p.name, 0]));
const settle = makeSettle({ gh, tally });

const repos = urgentFirst(inTurn(JSON.parse(gh("repo", "list", org, "--limit", "400", "--no-archived", "--json", "name,defaultBranchRef,isFork,isPrivate"))
  .filter((r) => r.defaultBranchRef?.name && (!only || only.includes(r.name))), now, max), live, states, org);
let touched = 0;
const visited = []; // repos the pin was planned for, for the alarm on one that cannot take it

// gel/bump-pin was the pin's own branch until ADR 0036. This job writes the pin now, so a PR left there only conflicts with it.
if (apply && live.some((p) => p.name === "pin")) {
  for (const old of JSON.parse(gh("search", "prs", "--owner", org, "--head", BUMP_BRANCH, "--state", "open", "--limit", "300", "--json", "url,repository"))) {
    const repo = old.repository.nameWithOwner;
    if (only && !only.includes(repo.split("/")[1])) continue;
    try {
      if (heldByHand(api, repo, old.url, me.login, HAND)) { log(`left  ${repo} ${old.url} has commits no job made, not closed`); continue; }
      gh("pr", "close", old.url, "--delete-branch", "--comment", "GEL moves its pin on `gel/batch` only now (flisk-sh/gel ADR 0036), so this branch is not needed.");
      log(`close ${repo} ${old.url} (the pin moves on ${BRANCH})`);
    } catch (e) { tally.fail++; log(`FAIL  ${repo} ${old.url} ${firstLine(e)}`); }
  }
}

for (const r of repos) {
  const repo = `${org}/${r.name}`;
  const base = r.defaultBranchRef.name;
  if (touched >= max) { tally.capped++; continue; }
  try {
    const [pr] = JSON.parse(gh("pr", "list", "-R", repo, "--head", BRANCH, "--state", "open", "--json", "url"));
    const commits = pr ? api(`repos/${repo}/pulls/${pr.url.split("/").pop()}/commits?per_page=100`) : [];
    const headlines = commits.map((c) => c.commit.message.split("\n")[0]);
    // the red-twice rule: a producer that was on OUT_AFTER red heads of this PR leaves the batch for this repo, and its own
    // job opens it on its own branch again (that job only stands back while gel/batch carries its commit)
    let marks = readMarks(pr ? JSON.parse(gh("pr", "view", pr.url, "--json", "body")).body : "");
    const marksBefore = JSON.stringify(marks);
    const head = commits.at(-1)?.sha;
    // a red the PR took over from the default branch is no producer's fault, and it goes away only when the branch is built
    // on a repaired default branch: the same files would otherwise stay red for ever (flisk.si#235)
    let repaired = false;
    if (pr && head) {
      const failedNow = redChecks(newest(readCheckRuns(api, repo, head)));
      const builtOn = commits[0].parents?.[0]?.sha;
      const before = failedNow.length && builtOn ? runsOf(repo, builtOn) : [];
      const inherited = redBecauseOfBase(failedNow, withStoppedLegs(redChecks(before), before));
      if (inherited) {
        delete marks.red[head];
        const today = api(`repos/${repo}/git/ref/heads/${base}`).object.sha;
        repaired = today !== builtOn && baseRepaired(inherited, runsOf(repo, today));
        log(`base  ${repo} ${pr.url} is red only because ${base} was (${inherited.join(", ")})${repaired ? `, and ${base} is green again: rebuilt` : ""}`);
      } else if (failedNow.length) {
        const noted = noteRed(marks, head, suspects(enabled.filter((p) => headlines.some((h) => madeBy(p, h)))));
        marks = noted.marks;
        for (const name of noted.left) {
          tally.out++; log(`out   ${repo} ${pr.url} ${name} leaves the batch (red ${OUT_AFTER} times: ${failedNow.join(", ")})`);
          if (apply) gh("pr", "comment", pr.url, "--body", `\`${name}\` leaves this batch: the PR went red ${OUT_AFTER} times with it in it (last: ${failedNow.join(", ")}). Its own job opens it on its own branch, so the other changes here keep moving.`);
        }
      }
    }
    const picked = pickProducers(enabled, { now, onlyNames, headlines, skip: marks.out });
    const producers = [];
    for (const p of picked) if (await ready(p)) producers.push(p);
    // a producer that cannot run must not lose the change it has on the branch: a rebuild or a close would drop it
    const lost = picked.filter((p) => !producers.includes(p) && headlines.some((h) => madeBy(p, h)));
    if (lost.length) { log(`hold  ${repo} ${pr.url} carries ${lost.map((p) => p.name).join(", ")}, which cannot run now, not rebuilt`); continue; }
    // with an open PR and nothing left to plan, the planning below finds nothing and closes it
    if (!producers.length && !pr) { tally.none++; continue; }
    const listing = once(() => { try { return api(`repos/${repo}/contents/.github/workflows?ref=${base}`).filter((f) => f.type === "file" && /\.ya?ml$/.test(f.name)).map((f) => f.path); } catch (e) { if (notFound(e)) return []; throw e; } });
    const cache = new Map();
    const readBase = (path) => { if (!cache.has(path)) cache.set(path, read(repo, path, base)); return cache.get(path); };
    const { planned, skipped, failed } = await planRepo(producers, { repo, base, fork: r.isFork, isPrivate: r.isPrivate, login: me?.login, headlines, readBranch: pr ? (path) => read(repo, path, BRANCH) : undefined, post, apply, now, read: readBase, workflows: listing, tree: once(() => api(`repos/${repo}/git/trees/${base}?recursive=1`)), log, required: once(() => requiredFor(repo, base)), api, states });
    for (const f of failed) { tally.fail++; log(`FAIL  ${repo} ${f.name}: ${f.error}`); }
    if (producers.some((p) => p.name === "pin") && !failed.some((f) => f.name === "pin")) visited.push({ repo, isPrivate: r.isPrivate, held: skipped.filter((s) => s.held) });
    if (pr && heldByHand(api, repo, pr.url, me?.login, HAND)) { tally.left++; log(`left  ${repo} ${pr.url} has commits no batch producer made, not overwritten`); continue; }
    if (!planned.length) {
      if (pr && apply && !failed.length) { gh("pr", "close", pr.url, "--delete-branch", "--comment", marks.out.length ? `Nothing else is pending for ${base}. ${marks.out.join(", ")} left the batch and open${marks.out.length === 1 ? "s" : ""} on its own branch.` : `Nothing is pending for ${base} any more.`); tally.closed++; log(`close ${repo} ${pr.url} (nothing pending)`); }
      else tally.none++;
      continue;
    }
    // a producer that failed here must not take its change off a branch that holds it: wait for a run where it plans
    if (pr && failed.some((f) => headlines.some((h) => madeBy(PRODUCERS.find((p) => p.name === f.name), h)))) { log(`hold  ${repo} ${pr.url} a producer it carries failed, not rebuilt`); continue; }
    const final = finalFiles(planned);
    const what = planned.map((p) => `${p.label}${p.notes.length ? ` [${p.notes.join("; ")}]` : ""}`).join(", ");
    let branchPaths = null;
    try { branchPaths = comparedPaths(api(`repos/${repo}/compare/${base}...${BRANCH}`).files); } catch (e) { if (!notFound(e)) throw e; }
    const same = sameFiles(final, branchPaths, (path) => read(repo, path, BRANCH));
    if (same && pr && !repaired) {
      log(`have  ${repo} ${pr.url} ${what}`); tally.have++;
      if (apply && JSON.stringify(marks) !== marksBefore) gh("pr", "edit", pr.url, "--body", prBody(planned, marks));
      settle(repo, base, pr.url); continue;
    }
    touched++;
    for (const p of planned) per[p.producer.name]++;
    if (!apply) { log(`would ${repo} ${what}`); continue; }

    // one commit per producer on top of the default branch, then the branch is moved once: one push, one CI wave.
    // A branch that already holds these files (its PR was closed by hand or never opened) only needs the PR.
    if (!same || repaired) push(repo, base, planned);
    let url;
    if (pr) { gh("pr", "edit", pr.url, "--title", prTitle(planned), "--body", prBody(planned, marks)); url = pr.url; tally.moved++; log(`moved ${repo} ${url} ${what}`);
      // the change a reviewer asked for comes from a producer, so whoever asked is told to look again (ADR 0037)
      const seen = JSON.parse(gh("pr", "view", url, "--json", "reviewDecision,reviews,latestReviews"));
      if (!same && changesRequested(seen)) log(`again ${repo} ${url} ${askAgain((a) => gh(...a), repo, url, seen)}`);
    }
    else { url = gh("pr", "create", "-R", repo, "--base", base, "--head", BRANCH, "--title", prTitle(planned), "--body", prBody(planned, marks)).trim(); tally.pr++; log(`pr    ${repo} ${url} ${what}`); }
    settle(repo, base, url);
  } catch (e) { tally.fail++; log(`FAIL  ${repo} ${firstLine(e)}`); }
}

function push(repo, base, planned) {
  let parent = api(`repos/${repo}/git/ref/heads/${base}`).object.sha;
  let tree = api(`repos/${repo}/git/commits/${parent}`).tree.sha;
  for (const p of planned) {
    tree = post(`repos/${repo}/git/trees`, { base_tree: tree, tree: p.files.map((f) => ({ path: f.path, mode: f.mode ?? "100644", type: "blob", ...(f.content === null ? { sha: null } : f.base64 ? { sha: post(`repos/${repo}/git/blobs`, { content: f.base64, encoding: "base64" }).sha } : { content: f.content }) })) }).sha;
    parent = post(`repos/${repo}/git/commits`, { message: `${p.title}${p.message ? `\n\n${p.message}` : ""}\n\n${signoff}`, tree, parents: [parent] }).sha;
  }
  try { post(`repos/${repo}/git/refs`, { ref: `refs/heads/${BRANCH}`, sha: parent }); }
  catch { post(`repos/${repo}/git/refs/heads/${BRANCH}`, { sha: parent, force: true }, "PATCH"); }
}

// The App may not write issues, so the alarm uses the workflow's own token. Without one (a run by hand) it is only in the log.
const issues = process.env.ISSUES_TOKEN;
if (apply && issues) {
  const asWorkflow = (args) => { const mine = process.env.GH_TOKEN; process.env.GH_TOKEN = issues; try { return gh(...args); } finally { process.env.GH_TOKEN = mine; } };
  heldAlarms({ gh: asWorkflow, home: `${org}/gel`, visited, privateTotal: only ? null : repos.filter((r) => r.isPrivate).length, log });
} else for (const { repo, held } of visited) for (const h of held) log(`held  ${repo} ${h.name}: ${h.why}`);

if (tally.capped) log(`\n--max ${max} reached: ${tally.capped} repos left for the next run`);
log(`\nproducers: ${enabled.filter((p) => states.has(p.name)).map((p) => `${p.name} ${per[p.name]}`).join(", ")} (repos it changes this run)`);
log(`batch: ${tally.pr} opened, ${tally.moved} moved, ${tally.have} already current, ${tally.none} with nothing pending, ${tally.closed} closed, ${tally.waiting} left to the merge job, ${tally.left} left to a person, ${tally.out} producers out of a batch, ${tally.capped} capped, ${tally.fail} failed${apply ? "" : " (dry run, pass --apply)"}`);
if (tally.fail) process.exit(1);
