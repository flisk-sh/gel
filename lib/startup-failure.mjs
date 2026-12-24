// Pure logic for scripts/startup-failures.mjs. A run that ends as `startup_failure` never started a job: GitHub refused the
// workflow itself (an Actions policy such as the default for `pull_request_target`, a bad `uses:` pin, a permissions
// mismatch with a called workflow). Nothing in the repo's own checks goes red for it: the failure shows on the closed
// PR's run list, after checks-green already looked, so it stayed unseen for days (flisk-sh/readme-score#150).

export const alarmTitle = (repo) => `GEL workflow startup failure in ${repo}`;

/** Runs that ended as startup_failure within `windowMs` of `now`, grouped by workflow, newest first. */
export function startupFailures(runs, { now = Date.now(), windowMs = 2 * 24 * 3600 * 1000 } = {}) {
  const groups = new Map();
  for (const r of runs ?? []) {
    if (r.conclusion !== "startup_failure") continue;
    if (now - Date.parse(r.created_at) > windowMs) continue;
    const key = r.path || r.name;
    const g = groups.get(key) ?? { workflow: r.name, path: r.path, count: 0, event: r.event, latest: r };
    g.count++;
    if (Date.parse(r.created_at) > Date.parse(g.latest.created_at)) g.latest = r;
    groups.set(key, g);
  }
  return [...groups.values()].sort((a, b) => Date.parse(b.latest.created_at) - Date.parse(a.latest.created_at));
}

/**
 * True when the workflow starts again: its newest finished run on the same event is newer than the last refused one and was not
 * refused. Another event proves nothing, because GitHub's policy for `pull_request_target` does not hold for a manual run.
 */
export function startsAgain(group, runs) {
  const newest = (runs ?? []).filter((r) => r.event === group.latest.event && r.conclusion)
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))[0];
  return Boolean(newest) && newest.conclusion !== "startup_failure" && Date.parse(newest.created_at) > Date.parse(group.latest.created_at);
}

/** The alarm body: one line per workflow, with the newest run to open (its annotation names the reason). */
export function alarmBody(repo, groups) {
  const lines = groups.map((g) => `- \`${g.path ?? g.workflow}\` (${g.workflow}): ${g.count} run${g.count === 1 ? "" : "s"} on \`${g.event}\`, newest ${g.latest.created_at}: ${g.latest.html_url}`);
  return [
    `GitHub refused to start these workflows in ${repo}, so no job ran and no check went red:`,
    "",
    ...lines,
    "",
    "Open the newest run: the error annotation on it says why (for example the default policy for `pull_request_target`, a pin that does not resolve, or permissions the caller does not grant).",
    "",
    "Opened by `scripts/startup-failures.mjs` (the Alarm on workflow startup failures workflow in flisk-sh/gel). It closes itself once each of these workflows starts again, or after two days with no startup failure in this repo.",
  ].join("\n");
}
