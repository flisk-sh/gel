// The claude.ai cloud tasks GEL relies on, and which of them stopped (docs/adr/0040). GitHub cannot list them, so each task
// writes a file of its name to the branch `cloud-tasks` at the start of every run; GitHub's date of that commit is its last run.
// scripts/needs-you.mjs reads the branch each morning and raises or closes the issue.
import { raise, resolve } from "./stuck.mjs";

export const BRANCH = "cloud-tasks";
export const TASKS = [
  { name: "unstick-prs", title: "Flisk: unstick our own PRs", every: 6 },
  { name: "fix-red-main", title: "Flisk: fix red default branches", every: 6 },
  { name: "weekly-upkeep", title: "Flisk: weekly upkeep", every: 168 },
];
/** Four missed runs, so one skipped or slow run raises nothing. */
export const LATE = 4;

export const issueTitle = (t) => `GEL loop stopped: cloud task ${t.name}`;

/** last: the ISO time of the task's newest file, or null. Returns null while it runs, else what to write in the issue. */
export function stopped(task, last, now = Date.now()) {
  if (last && now - Date.parse(last) <= task.every * LATE * 3_600_000) return null;
  return [
    `The claude.ai cloud task "${task.title}" should run every ${task.every} hours. ${last ? `Its last run was ${last.slice(0, 16).replace("T", " ")} UTC.` : "It never reported a run."}`, "",
    "It was deleted, paused, or its runs fail before they start. Look at https://claude.ai/code/routines. When it is gone, ask a Claude session to create it again:", "",
    `- what it does: AGENTS.md, search for "${task.title}"`,
    `- when it is not wanted any more: take it out of \`TASKS\` in lib/cloud-tasks.mjs`, "",
    "This issue closes itself after the next run. Why it exists: docs/adr/0040.",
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
