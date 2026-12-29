// The workflows whose newest run on the default branch failed, also when that run belongs to an older commit (docs/adr/0126). The checks of
// the newest commit do not show those: a job that runs once a week goes out of sight with the next merge. Reads GitHub through `api(path)`.
import { billingBlocked, isCiRepair } from "./red-defaults.mjs";
import { NS_BRANCH } from "./north-star-branch.mjs";

const DAY = 86_400_000;
export const LOOK_BACK = 14 * DAY;
// Started by the repository itself. A run a person started by hand can fail for what they typed, so it can only clear a failure.
const OWN = new Set(["schedule", "push", "dynamic", "workflow_run"]);
const FAILED = new Set(["failure", "timed_out"]);
const SAID_NOTHING = new Set(["cancelled", "skipped", "neutral", "stale", "action_required"]);
const DEPENDABOT = "dynamic/dependabot/";

/** Dependabot has one workflow for everything it updates; what a run is about is in its name, before the number of the update. */
const nameOf = (run) => String(run.name).replace(/ - Update #\d+$/, "");
export const jobKey = (run) => `${run.workflow_id}/${run.event === "dynamic" ? nameOf(run) : ""}`;

/** Pure: the newest run that says something about the workflow, or undefined. runs: the newest first. */
export const newestVerdict = (runs) => runs.find((r) => r.status === "completed" && !SAID_NOTHING.has(r.conclusion) && !r.event.startsWith("pull_request") && (OWN.has(r.event) || !FAILED.has(r.conclusion)));

/** Where the fixer reads how to repair one. Only a person merges a change to that file (GUIDE_PATHS in lib/merge-green.mjs). */
export const GUIDE = "How to repair it: docs/red-checks.md of flisk-sh/gel";
const plain = (s) => String(s).replace(/[\s|"]+/g, " ").trim().slice(0, 100);
export const lineOf = (run, job, step) => `Workflow "${plain(nameOf(run))}" failed in its newest run, on an older commit, so the checks of the newest one can be green: ${job ? `job ${plain(job)}${step ? `, step ${plain(step)}` : ""}, ` : ""}${run.html_url}. ${GUIDE}`;

/**
 * One line per workflow that is red now. Left out: runs of the newest commit (`head`: its checks show them), workflows that are switched off or whose
 * file is gone, a job GitHub did not start because of billing, a run from before a CI repair or a new Dependabot config (the next run has to
 * tell), and a north star that was measured and missed its target: that is red on purpose, and only the product can change it.
 */
export function redWorkflows(api, { repo, branch, head, now = Date.now(), notFound = (e) => /\b404\b/.test(String(e?.stderr ?? "") + e?.message) }) {
  const since = new Date(now - LOOK_BACK).toISOString().slice(0, 10);
  const on = `branch=${encodeURIComponent(branch)}`;
  const failed = [...FAILED].flatMap((s) => api(`repos/${repo}/actions/runs?${on}&status=${s}&created=${encodeURIComponent(`>=${since}`)}&per_page=100`).workflow_runs).filter((r) => OWN.has(r.event));
  const orNull = (path) => { try { return api(path); } catch (e) { if (notFound(e)) return null; throw e; } };
  let repaired;
  const repairedAfter = (at) => {
    repaired ??= api(`repos/${repo}/pulls?state=closed&base=${encodeURIComponent(branch)}&sort=updated&direction=desc&per_page=50`).filter((p) => p.merged_at && isCiRepair(p)).map((p) => p.merged_at);
    return repaired.some((m) => m > at);
  };
  const newestCommit = (query) => orNull(`repos/${repo}/commits?${query}&per_page=1`)?.[0]?.commit.committer.date ?? "";
  const out = [];
  for (const first of new Map(failed.map((r) => [jobKey(r), r])).values()) {
    const key = jobKey(first), dynamic = first.event === "dynamic";
    const flow = orNull(`repos/${repo}/actions/workflows/${first.workflow_id}`);
    if (flow?.state !== "active") continue;
    // GitHub goes on calling a workflow active after its file was deleted
    if (!dynamic && !orNull(`repos/${repo}/contents/${flow.path}?ref=${encodeURIComponent(branch)}`)) continue;
    const run = newestVerdict(api(`repos/${repo}/actions/workflows/${first.workflow_id}/runs?${on}&per_page=100`).workflow_runs.filter((r) => jobKey(r) === key));
    if (!run || !FAILED.has(run.conclusion) || run.head_sha === head) continue;
    if (repairedAfter(run.created_at)) continue;
    if (flow.path.startsWith(DEPENDABOT) && newestCommit(`path=.github/dependabot.yml&sha=${encodeURIComponent(branch)}`) > run.created_at) continue;
    const job = api(`repos/${repo}/actions/runs/${run.id}/jobs?per_page=100`).jobs.find((j) => FAILED.has(j.conclusion));
    if (job && !job.steps?.length && billingBlocked({ annotations: api(`repos/${repo}/check-runs/${job.id}/annotations`) })) continue;
    if (/(^|\/)north-star\.ya?ml$/.test(flow.path) && newestCommit(`sha=${NS_BRANCH}`) > run.created_at) continue;
    out.push(lineOf(run, job?.name, job?.steps?.find((s) => FAILED.has(s.conclusion))?.name));
  }
  return out;
}
