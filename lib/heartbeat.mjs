// What one beat does (ADR 0031). A beat is a run of heartbeat.yml that GitHub held for the environment's wait timer.
export const EVERY_MS = 15 * 60_000;
export const MIN_WAIT_MS = 10 * 60_000;

/**
 * Pure: start a merge run when the newest full one was created a beat ago, or there is none. `runs` is newest first, as the
 * API lists them. A run after a dogfood run (`workflow_run`) stays for gel alone, and a cancelled one merged nothing: neither
 * counts, or a busy gel keeps the merge job from every other repository.
 */
export const mergeDue = (runs, now) => {
  const last = (runs ?? []).find((r) => r.event !== "workflow_run" && r.conclusion !== "cancelled");
  return !last || now - new Date(last.created_at) >= EVERY_MS;
};

/**
 * Pure: how many minutes a merge run stays, and for which repositories ("" is all). GitHub keeps one waiting run per
 * concurrency group and cancels it when another one comes, so a run after a dogfood run may have taken the place of the full
 * run a beat started. It then does that run's work: it stays for gel alone only when a full run is not due.
 */
export const mergeStay = (event, runs, now) => (event !== "workflow_run" || mergeDue(runs, now) ? { wait: 30, waitFor: "" } : { wait: 15, waitFor: "gel" });

/**
 * Pure: only a run that was really held may start the next one. GitHub creates a missing environment with no wait timer,
 * and a beat that starts the next one at once would loop without a pause.
 */
export const mayBeatAgain = (ownCreatedAt, now) => now - new Date(ownCreatedAt) >= MIN_WAIT_MS;
