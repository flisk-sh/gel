// Which check runs make a repository's default branch red. The fixer (a cloud task) works from this list because a cloud
// session can only open repositories it is told about by name.
import { newest } from "./merge-green.mjs";

const FAILED = new Set(["failure", "timed_out", "cancelled", "startup_failure"]);
const privateSonar = (run, isPrivate) => isPrivate && run.app?.slug === "sonarqubecloud";

// Everything GitHub shows as a red cross on the head commit: failed, timed out and cancelled check runs (a cancelled one is
// named so, it only needs a re-run) and failed commit statuses. Left out, because no code change helps: a job that never
// started because of billing, and SonarCloud on a private repository (noPlanRuns lists those).
export function redRuns(runs, { isPrivate, statuses = [] }) {
  return [
    ...newest(runs)
      .filter((r) => r.status === "completed" && FAILED.has(r.conclusion))
      .filter((r) => !billingBlocked(r) && !privateSonar(r, isPrivate))
      .map((r) => (r.conclusion === "cancelled" ? `${r.name} (cancelled)` : r.name)),
    ...statuses.filter((s) => s.state === "failure" || s.state === "error").map((s) => s.context),
  ];
}

export const noPlanRuns = (runs, { isPrivate }) =>
  newest(runs).filter((r) => r.status === "completed" && FAILED.has(r.conclusion) && privateSonar(r, isPrivate)).map((r) => r.name);

// A head commit whose checks are still running is not green yet, so it must not count as fixed.
export const running = (runs, statuses = []) => newest(runs).some((r) => r.status !== "completed") || statuses.some((s) => s.state === "pending");

// The fixer's shards each take the first repositories of their share, so one they cannot fix would starve the rest.
// Moving the list on by 8 (4 shards, 2 each) every hour gives every repository its turn.
export const rotate = (list, at) => {
  const by = list.length ? (Math.floor(Date.parse(at) / 3_600_000) * 8) % list.length : 0;
  return [...list.slice(by), ...list.slice(0, by)];
};

// history: repo -> { since, failing, fixedAt?, pr? }. A repository red now keeps its first date; one that was red and
// is not any more is fixed (pr: the merged fix pull request, when one is known). held: repositories not known to be green.
export function updateHistory(history, red, now, prFor = () => undefined, held = new Set()) {
  const next = { ...history };
  const redNames = new Set(red.map((r) => r.repo));
  for (const r of red) next[r.repo] = { since: next[r.repo]?.since && !next[r.repo]?.fixedAt ? next[r.repo].since : now, failing: r.failing };
  for (const [repo, h] of Object.entries(history)) {
    if (!redNames.has(repo) && !held.has(repo) && !h.fixedAt) next[repo] = { ...h, fixedAt: now, pr: prFor(repo) };
  }
  return next;
}

const section = (title, list) => (list.length ? [`## ${title}`, "", ...list.map((b) => `- ${b.repo}: ${b.checks.join(", ")}`), ""] : []);

export function reportMarkdown(history, now, blocked = []) {
  const rows = Object.entries(history);
  const open = rows.filter(([, h]) => !h.fixedAt).sort((a, b) => a[1].since.localeCompare(b[1].since));
  const done = rows.filter(([, h]) => h.fixedAt).sort((a, b) => b[1].fixedAt.localeCompare(a[1].fixedAt));
  const day = (t) => t.slice(0, 16).replace("T", " ");
  return [
    `# Red default branches (${day(now)} UTC)`,
    "",
    `${done.length} fixed, ${open.length} still red.`,
    "",
    ...section("Blocked by GitHub billing (only the account owner can clear this: no code change helps)", blocked.filter((b) => b.why !== "private-sonar")),
    ...section("SonarCloud cannot analyse these private repositories (no plan covers them: no code change helps)", blocked.filter((b) => b.why === "private-sonar")),
    "## Fixed",
    "",
    "| Repository | Was failing | Red since | Fixed | Pull request |",
    "|---|---|---|---|---|",
    ...done.map(([r, h]) => `| ${r} | ${h.failing.join(", ")} | ${day(h.since)} | ${day(h.fixedAt)} | ${h.pr ?? "-"} |`),
    "",
    "## Still red",
    "",
    "| Repository | Failing | Red since |",
    "|---|---|---|",
    ...open.map(([r, h]) => `| ${r} | ${h.failing.join(", ")} | ${day(h.since)} |`),
    "",
  ].join("\n");
}

// GitHub does not start a job when the account's payment failed or the spending limit is reached; the only record is an
// annotation ("The job was not started because recent account payments have failed ..."). No code change fixes that.
export const BILLING = /not started because recent account payments have failed|spending limit needs to be increased/i;
export const billingBlocked = (run) => BILLING.test([run.output?.title, run.output?.summary, ...(run.annotations ?? []).map((a) => a.message)].filter(Boolean).join(" "));
