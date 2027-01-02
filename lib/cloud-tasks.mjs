// The claude.ai cloud tasks GEL relies on, and which of them stopped (docs/adr/0040). GitHub cannot list them, so each task
// writes a file of its name to the branch `cloud-tasks` at the start of every run; GitHub's date of that commit is its last run.
// scripts/cloud-tasks.mjs reads the branch with every run of the schedule watchdog and raises or closes the issue (docs/adr/0069).
import { raise, resolve } from "./stuck.mjs";

export const BRANCH = "cloud-tasks";
export const TASKS = [
  { name: "unstick-prs", title: "Flisk: unstick our own PRs", every: 12 },
  { name: "fix-red-main", title: "Flisk: fix red default branches", every: 12 },
  { name: "weekly-upkeep", title: "Flisk: weekly upkeep", every: 168 },
];
/** Two missed runs in a row, and an hour for a slow start: one skipped run raises nothing. */
export const LATE = 2;
const SLOW_MS = 3_600_000;

export const issueTitle = (t) => `GEL loop stopped: cloud task ${t.name}`;

/** Did it miss LATE runs? last: the ISO time of its newest file, or null. */
export const isLate = (task, last, now = Date.now()) => !last || now - Date.parse(last) > task.every * LATE * 3_600_000 + SLOW_MS;

/** The time of the task's newest file, or null when there is none. api(path) reads GitHub. */
export function lastRunOf(name, { api, home, notFound }) {
  // no branch or no file is "never reported"; any other error must not read as "stopped"
  try { return api(`repos/${home}/commits?sha=${BRANCH}&path=${name}&per_page=1`)[0]?.commit.committer.date ?? null; }
  catch (e) { if (notFound(e)) return null; throw e; }
}

/** last: the ISO time of the task's newest file, or null. Returns null while it runs, else what to write in the issue. */
export function stopped(task, last, now = Date.now()) {
  if (!isLate(task, last, now)) return null;
  return [
    `The claude.ai cloud task "${task.title}" should run every ${task.every} hours. ${last ? `Its last run was ${last.slice(0, 16).replace("T", " ")} UTC.` : "It never reported a run."}`, "",
    "Until it runs again, nothing does its work. The reason is on https://claude.ai/code/routines, at its last run:", "",
    "- the Claude usage limit was reached, as on 2026-12-26: it runs again by itself after the reset, and nobody has to do anything",
    "- it is paused: switch it on",
    "- it is gone: ask a Claude session to create it again", "",
    `- what it does: AGENTS.md, search for "${task.title}"`,
    `- when it is not wanted any more: take it out of \`TASKS\` in lib/cloud-tasks.mjs`, "",
    "This issue closes itself after the next run. Why it exists: docs/adr/0040 and docs/adr/0069.",
  ].join("\n");
}

/** One line per task. gh(args) writes issues in `home`; null only reports. */
export function watchTasks({ lastRun, home, gh, tasks = TASKS, now = Date.now() }) {
  return tasks.map((t) => {
    const last = lastRun(t.name), why = stopped(t, last, now);
    if (gh && why) raise(gh, home, issueTitle(t), why);
    if (gh && !why) resolve(gh, home, issueTitle(t), "It runs again.");
    return `cloud task ${t.name}: ${why ? "stopped" : "runs"}, last ${last ?? "never"}`;
  });
}
