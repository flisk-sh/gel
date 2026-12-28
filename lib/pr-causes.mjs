// Why pull requests get stuck, counted from facts GitHub has: which CI step failed, and which file conflicts (ADR 0028).
// Pure: scripts/pr-causes.mjs reads GitHub. The same cause in several pull requests is a problem of the repo, not of the
// person who opened them, so it gets one fix at the source.

export const MIN_PRS = 3; // the same cause in fewer pull requests is chance
export const CHEAP_SECONDS = 60; // a step this fast can run before the push
export const QUIET_DAYS = 7; // a step that failed nowhere for this long is fixed: its old failures stay in the count for another week

const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor((s.length - 1) / 2)] : 0; };
const byCount = (a, b) => b.prs - a.prs || (a.name < b.name ? -1 : 1);

/**
 * One row per failing step. `runs`: [{ pr, failed: [{ job, step, jobStart, jobEnd, seconds }] }], where pr names the branch it ran for. The job's
 * times are in ms, `seconds` is how long the step took.
 * A step whose job always started after another failed job had ended only passes that failure on (a "Summary" job, or a job
 * that downloads what the failed one should have built): left out.
 */
export function stepCauses(runs) {
  const key = (f) => `${f.job}\0${f.step}`;
  const follows = (f, failed) => failed.some((o) => o.job !== f.job && o.jobEnd <= f.jobStart);
  const first = new Set(runs.flatMap(({ failed }) => failed.filter((f) => !follows(f, failed)).map(key)));
  const rows = new Map();
  for (const { pr, failed } of runs) {
    const causes = new Map(failed.filter((f) => first.has(key(f))).map((f) => [key(f), f]));
    for (const [k, { job, step, jobEnd, seconds }] of causes) {
      const row = rows.get(k) ?? { name: `${job} > ${step}`, branches: new Set(), runs: 0, alone: 0, seconds: [], last: 0 };
      row.branches.add(pr); row.runs++; row.seconds.push(seconds);
      row.last = Math.max(row.last, jobEnd); // when it failed, not when its run began
      if (causes.size === 1) row.alone++;
      rows.set(k, row);
    }
  }
  return [...rows.values()].map((r) => ({ name: r.name, prs: r.branches.size, runs: r.runs, alone: r.alone, seconds: median(r.seconds), last: r.last })).sort(byCount);
}

/** One row per conflicting file. `conflicts`: [{ pr, files }]. */
export function conflictCauses(conflicts) {
  const rows = new Map();
  for (const { files } of conflicts) for (const f of new Set(files)) {
    const row = rows.get(f) ?? { name: f, prs: 0, alone: 0 };
    row.prs++; if (new Set(files).size === 1) row.alone++;
    rows.set(f, row);
  }
  return [...rows.values()].sort(byCount);
}

// GEL's own step holds many guards, and some need the pull request itself: `gel metrics` says which guard it was.
const BUNDLE = / > Run guards$/;

/** What to do about it, only where the numbers are clear. Never more than one per cause. `at`: when it was counted (ISO). */
export function advice({ steps = [], conflicts = [] }, at) {
  const quiet = (s) => Date.parse(at) - s.last > QUIET_DAYS * 86_400_000;
  return [
    ...conflicts.filter((c) => c.prs >= MIN_PRS).map((c) => ({ kind: "conflict", name: c.name, prs: c.prs, text: `\`${c.name}\` conflicts in ${c.prs} open pull requests (in ${c.alone} it is the only conflict). Give each pull request a file of its own there, or generate the file after the merge.` })),
    ...steps.filter((s) => s.prs >= MIN_PRS && s.seconds <= CHEAP_SECONDS && !quiet(s) && !BUNDLE.test(s.name)).map((s) => ({ kind: "step", name: s.name, prs: s.prs, text: `\`${s.name}\` failed in ${s.prs} pull requests (${s.runs} runs, alone in ${s.alone}) and takes ${Math.round(s.seconds)} s. Run it before the push.` })),
  ];
}

export const issueTitle = (repo, a) => `Repeated PR failure in ${repo}: ${a.name}`.slice(0, 200);
export const issueBody = (a, { days, at }) => `${a.text}\n\nCounted by \`scripts/pr-causes.mjs\` on ${at.slice(0, 10)} (CI runs of the last ${days} days, conflicts of today). GEL updates this issue each week and closes it when fewer than ${MIN_PRS} pull requests have the cause, or when a step has not failed for ${QUIET_DAYS} days.\n\nDone means: the cause is gone at its source, or the repo's own pre-push hook runs the check and prints the command that fixes it. Do not remove or weaken the CI check. Example: flisk-sh/flisk-cli, \`docs/design/adr-changelog-files.md\` and \`docs/design/adr-pre-push-checks.md\`.`;

export function markdown(repos, { at, days, partial = [] }) {
  const out = ["# Why pull requests get stuck", "", `CI runs of the last ${days} days and the open conflicts, in public repositories. Written ${at} by \`scripts/pr-causes.mjs\`.`, ""];
  const cell = (s) => s.replaceAll("|", "\\|");
  for (const r of repos) {
    if (!r.steps.length && !r.conflicts.length) continue;
    out.push(`## ${r.repo}`, "");
    if (r.steps.length) out.push("| Failing step | PRs | Runs | Alone | Seconds |", "|---|---|---|---|---|", ...r.steps.slice(0, 12).map((s) => `| ${cell(s.name)} | ${s.prs} | ${s.runs} | ${s.alone} | ${Math.round(s.seconds)} |`), "");
    if (r.conflicts.length) out.push("| Conflicting file | Open PRs | Only conflict |", "|---|---|---|", ...r.conflicts.slice(0, 8).map((c) => `| ${cell(c.name)} | ${c.prs} | ${c.alone} |`), "");
    const next = advice(r, at);
    if (next.length) out.push("**Fix at the source:**", "", ...next.map((a) => `- ${a.text}`), "");
  }
  if (partial.length) out.push(`Not complete: ${partial.join("; ")}.`, "");
  return out.join("\n");
}
