// Which pull requests from forks may merge by themselves (scripts/merge-green.mjs). No I/O, so tests can run every case.
// Outside code is not agent code: a person with write access has to have approved exactly the commit that merges, and
// anything that cannot be read counts as "no". docs/adr/0032.
import { EXCLUDED, NO_APP_MERGE, HOLD_LABEL, SETTLE_MS, STALE_MS, newest, testsCode } from "./merge-green.mjs";

// secrets and ship as for every pull request. gel and .github too: their code runs with the App's keys or in every repository.
export const CONTRIBUTOR_EXCLUDED = [...new Set([...EXCLUDED, ...NO_APP_MERGE, "gel", ".github"])];
export const CONTRIBUTORS_PER_RUN = 3;
// Whose approval ships. Write access alone is not enough: outside contributors in flisk-sh/reviewers have it, and could
// approve each other. A name is added by a pull request to this list. docs/adr/0032.
export const CONTRIBUTOR_APPROVERS = ["odykyi", "AK-Lmn"];
const WRITERS = ["admin", "write"]; // the permission API reports maintain as write and triage as read
const OPINIONS = ["APPROVED", "CHANGES_REQUESTED", "DISMISSED"]; // a later comment takes nothing back
const OK = ["success", "skipped", "neutral"];

/** Each reviewer's standing review: their newest one that says yes, no, or was dismissed. `reviews` oldest first, as listed. */
export function standing(reviews) {
  const by = new Map();
  for (const r of reviews) if (r.user && OPINIONS.includes(r.state)) by.set(r.user.login, r);
  return [...by.values()];
}

/** The standing approvals of exactly `head`, by a person who is not the author. Their write access is checked by verdict. */
export const approvals = (reviews, head, author) =>
  standing(reviews).filter((r) => r.state === "APPROVED" && r.commit_id === head && r.user.type === "User" && r.user.login !== author);

export const inGithubDir = (file) => [file.filename, file.previous_filename].some((p) => p?.toLowerCase().startsWith(".github/"));

/**
 * pr: `pulls/{n}`. files: `pulls/{n}/files`, all pages. reviews: `pulls/{n}/reviews`, all pages. timeline: the issue
 * timeline, all pages. permissions: reviewer login -> permission. workflows: `actions/runs?head_sha=`. runs, statuses:
 * check runs and commit statuses of the head. required: the base branch's required check names, null when unreadable.
 * Returns { verdict: "merge" | "wait" | "skip", why }.
 */
export function contributorVerdict({ pr, repo, base, files, reviews, timeline, permissions, workflows, runs, statuses, required, now = Date.now(), approvers = CONTRIBUTOR_APPROVERS }) {
  const skip = (why) => ({ verdict: "skip", why });
  const wait = (why) => ({ verdict: "wait", why });
  if (CONTRIBUTOR_EXCLUDED.includes(repo)) return skip("a person merges contributor pull requests here");
  if (pr.state !== "open") return skip("not open");
  if (pr.head.repo?.full_name === pr.base.repo.full_name) return skip("not from a fork");
  if (pr.user?.type !== "User") return skip("not opened by a person");
  if (pr.draft) return skip("draft");
  if (pr.labels.some((l) => l.name === HOLD_LABEL)) return skip(`labelled ${HOLD_LABEL}`);
  if (pr.base.ref !== base) return skip(`goes into ${pr.base.ref}, not ${base}`);
  // GitHub lists at most 3000 files: a list that does not add up may hide a workflow
  if (files.length !== pr.changed_files) return skip("not every changed file could be listed");
  if (files.some(inGithubDir)) return skip("changes .github/");

  const no = standing(reviews).find((r) => r.state === "CHANGES_REQUESTED");
  if (no) return skip(`${no.user.login} requests changes`);
  const yes = approvals(reviews, pr.head.sha, pr.user.login).filter((r) => approvers.includes(r.user.login) && WRITERS.includes(permissions[r.user.login]));
  if (!yes.length) return skip("no approval of the head commit by a named approver with write access");
  // an approval given against another base branch judged another diff
  const retargeted = Math.max(0, ...timeline.filter((e) => e.event === "base_ref_changed").map((e) => Date.parse(e.created_at)));
  const approved = yes.map((r) => Date.parse(r.submitted_at)).filter((t) => t > retargeted);
  if (!approved.length) return skip("the base branch changed after the approval");

  if (workflows.total_count > workflows.workflow_runs.length) return skip("more than 100 workflow runs");
  if (workflows.workflow_runs.some((w) => w.conclusion === "action_required" || ["action_required", "waiting"].includes(w.status))) return skip("workflow runs await approval");
  if (required === null) return skip("the required checks cannot be read");
  // without one, "green" is only whatever happens to have registered
  if (!required.length) return skip("the base branch requires no check");

  const latest = newest(runs);
  if (workflows.workflow_runs.some((w) => w.status !== "completed") || latest.some((r) => r.status !== "completed") || statuses.some((s) => s.state === "pending")) return wait("checks running");
  const failed = [...latest.filter((r) => !OK.includes(r.conclusion)).map((r) => r.name), ...statuses.filter((s) => s.state !== "success").map((s) => s.context)];
  if (failed.length) return skip(`checks failed: ${failed.join(", ")}`);
  const passed = new Set([...latest.map((r) => r.name), ...statuses.map((s) => s.context)]);
  const missing = required.filter((n) => !passed.has(n));
  if (missing.length) return wait(`required checks not reported: ${missing.join(", ")}`);
  const tests = latest.filter((r) => r.conclusion === "success" && testsCode(r));
  if (!tests.length) return skip("no test or build check passed");
  if (now - Math.max(...tests.map((r) => Date.parse(r.completed_at))) > STALE_MS) return skip("checks are over a week old: run them again");

  if (now - Math.min(...approved) < SETTLE_MS) return wait("approved less than 10 minutes ago");
  if (pr.mergeable === false) return skip("merge conflict");
  if (pr.mergeable !== true || pr.mergeable_state === "unknown") return wait("GitHub is still checking for conflicts");
  // blocked, behind: a rule a person would meet. The App must not merge past it, even where it could.
  if (!["clean", "unstable", "has_hooks"].includes(pr.mergeable_state)) return skip(`GitHub says ${pr.mergeable_state}`);
  return { verdict: "merge", why: "approved and every check passed" };
}
