// What one beat does (ADR 0031). A beat is a run of heartbeat.yml that GitHub held for the environment's wait timer.
export const EVERY_MS = 15 * 60_000;
export const MIN_WAIT_MS = 10 * 60_000;

/**
 * Pure: when the newest merge run that serves every repository was created. runs: newest first, as GitHub lists them.
 * The run after a dogfood run stays for gel alone (ADR 0051), and a cancelled one gave up its place in the queue, so
 * neither may postpone the next full run.
 */
export const lastFullRun = (runs = []) => runs.find((r) => r.event !== "workflow_run" && r.conclusion !== "cancelled")?.created_at;

/**
 * Pure: start a merge run when the newest full one was created a full beat ago, or there is none. `runs` is newest first, as the
 * API lists them. A run after a dogfood run (`workflow_run`) stays for gel alone, and a cancelled one merged nothing: neither
 * counts, or a busy gel keeps the merge job from every other repository.
 */
export const mergeDue = (runs, now) => {
  const last = lastFullRun(runs ?? []);
  return !last || now - new Date(last) >= EVERY_MS;
};

/**
 * Pure: only a run that was really held may start the next one. GitHub creates a missing environment with no wait timer,
 * and a beat that starts the next one at once would loop without a pause.
 */
export const mayBeatAgain = (ownCreatedAt, now) => now - new Date(ownCreatedAt) >= MIN_WAIT_MS;
