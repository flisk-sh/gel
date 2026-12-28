// What happens to a deploy after lib/safe-deploy.mjs has rewritten it: the action is pinned and kept current, the rollout PR
// is landed, and a repo whose deploys stopped getting through is named. scripts/safe-deploy.mjs does the reading and writing.

import { readCheckRuns } from "./check-runs.mjs";
import { parseYaml } from "./yaml-lite.mjs";
import { readOpen } from "./reviews.mjs";
import { GEL_PUSHERS, pushedOnlyBy, pushesPath, UNPROVEN } from "./merge-green.mjs";

// The action is pinned to a commit: repos with their own pin check refuse a branch name. The job moves the pin when it changes.
const USES = /(uses:[ \t]+flisk-sh\/\.github\/actions\/safe-deploy@)([\w.-]+)([ \t]+#[^\n]*)?/g;
const RUNNER = /((?:bunx|npx|bun x|pnpm (?:exec|dlx)|yarn)(?: --(?![\w-])| --?\w[\w-]*)* (wrangler@[\w.-]+))[ \t]+deploy/;

/**
 * The pin as written: { ref: the 40-hex `sha`, version: its `# vN` comment from the newest release `tag` }. Repos with their
 * own pin check want both (flisk-cli scripts/scores/action-consistency.mjs), so `# main` or a mutable ref is never written.
 * `commits`: flisk-sh/.github's main, newest first. Those before `sha` are `newer`: they hold the same action, and Dependabot
 * pins them, so a repo that has one keeps it. Moving it back undid Dependabot on every run (flisk-sh/flisk-cli#1289).
 */
export function actionPin(sha, tag, commits = []) {
  if (!/^[0-9a-f]{40}$/.test(sha ?? "") || !/^v\d[\w.-]*$/.test(tag ?? "")) throw new Error(`cannot pin safe-deploy to ${sha} # ${tag}`);
  const at = commits.findIndex((c) => c.sha === sha);
  return { ref: sha, version: `${tag} (+${sha.slice(0, 7)})`, newer: new Set((at < 0 ? commits : commits.slice(0, at)).map((c) => c.sha)) };
}

/**
 * A workflow that uses the action, with its pin moved to `pin.ref` and a `wrangler:` line an early rewrite cut short (the runner
 * and its flags were lost) completed from the deploy commands. null when nothing changes.
 */
export function repin(text, pin) {
  let next = text.replace(USES, (line, head, ref, comment) => ((ref === pin.ref || pin.newer?.has(ref)) && /#[ \t]*v?\d/.test(comment ?? "") ? line : `${head}${pin.ref} # ${pin.version}`));
  const cut = next.match(/^[ \t]+wrangler: (wrangler@[\w.-]+)[ \t]*$/m)?.[1];
  if (cut) {
    const full = next.split("\n").map((line) => line.match(RUNNER)).find((m) => m?.[2] === cut)?.[1];
    if (full) next = next.replace(`wrangler: ${cut}`, `wrangler: ${full}`);
  }
  return next === text ? null : next;
}

/**
 * Lands one rollout PR: merged only when every check on it is green, required or not. Auto-merge would wait for the required
 * ones alone, and a failing check that is not required (a repo's own pin check) then reaches main and stops its deploys.
 * A branch somebody else pushed to is left to a person (docs/adr/0014).
 * `gh`, `api` and `green` are the caller's. Returns { state: "merged" | "waiting" | "held", why }.
 */
export function land({ gh, api, green, repo, prUrl }) {
  // An earlier run may have armed auto-merge; it would bypass the rule above.
  try { gh("pr", "merge", prUrl, "--disable-auto"); } catch { /* not armed */ }
  const pr = JSON.parse(gh("pr", "view", prUrl, "--json", "headRefName,headRefOid,mergeStateStatus,reviewDecision,reviews"));
  const runs = readCheckRuns(api, repo, pr.headRefOid);
  if (!green(runs, pr.mergeStateStatus, pr)) return { state: "waiting", why: "until every check is green" };
  if (!pushedOnlyBy({ ...pr, pushes: api(pushesPath(repo, pr.headRefName)) }, GEL_PUSHERS)) return { state: "held", why: UNPROVEN };
  if (readOpen(gh, prUrl)) return { state: "held", why: "a review comment is not resolved" };
  try { gh("pr", "merge", prUrl, "--squash", "--delete-branch", "--match-head-commit", pr.headRefOid); }
  catch (e) { return { state: "held", why: String(e.stderr ?? e.message).split("\n")[0] }; }
  return { state: "merged", why: "" };
}

const ACTION_USE = "flisk-sh/.github/actions/safe-deploy@";
const list = (x) => (Array.isArray(x) ? x : x ? [x] : []);

/**
 * What a finished run says about the deploy itself: "passing", "stuck", "unknown" (the deploy had nothing to do), or null when
 * the workflow or its jobs cannot be read. A run also fails for a job the deploy does not wait for (flisk-sh/gel#626: the Mac
 * tests hung, and the site had no change to deploy). `jobs` are the jobs of the run's last attempt.
 */
export function deployOutcome(workflowThen, jobs) {
  let defs;
  try { defs = parseYaml(workflowThen)?.jobs; } catch { return null; }
  if (!defs || typeof defs !== "object" || !jobs?.length) return null;
  const ran = (id) => jobs.find((j) => j.name === String(defs[id]?.name ?? id));
  const before = (id, seen = new Set()) => { for (const n of list(defs[id]?.needs)) if (!seen.has(n)) { seen.add(n); before(n, seen); } return seen; };
  const deploys = Object.keys(defs).filter((id) => list(defs[id]?.steps).some((s) => String(s?.uses ?? "").startsWith(ACTION_USE)));
  const states = deploys.map((id) => {
    const job = ran(id);
    if (!job) return null; // a matrix or a name with an expression: the run's own result decides
    if (job.conclusion === "success") return "passing";
    if (job.conclusion !== "skipped") return "stuck";
    const waitsFor = [...before(id)].map(ran);
    if (waitsFor.includes(undefined)) return null;
    return waitsFor.some((j) => !["success", "skipped"].includes(j.conclusion)) ? "stuck" : "unknown";
  });
  if (!states.length || states.includes(null)) return null;
  return ["stuck", "unknown"].find((s) => states.includes(s)) ?? "passing";
}

/**
 * Why a repo's deploys are not getting through, or "". `run` is the last finished run of the workflow on the default branch,
 * `outcome` what deployOutcome() says of it.
 */
export function stuck(run, failed, workflowThen, outcome = null) {
  // A run of the workflow from before it used the action says nothing about the rollout; counting it keeps the job red for good.
  if (workflowThen !== undefined && !workflowThen.includes(ACTION_USE)) return "";
  if (run?.conclusion === "failure" && (outcome === null || outcome === "stuck")) return `the last deploy failed: ${run.html_url}`;
  if (run?.conclusion === "skipped" && failed.length) return `deploys are skipped while the default branch fails ${failed.join(", ")}`;
  return "";
}
