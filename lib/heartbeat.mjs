// What one beat does (ADR 0031). A beat is a run of heartbeat.yml that GitHub held for the environment's wait timer.
export const EVERY_MS = 15 * 60_000;
export const MIN_WAIT_MS = 10 * 60_000;

/** Pure: start a merge run when the newest one was created a full beat ago, or there is none. */
export const mergeDue = (lastCreatedAt, now) => !lastCreatedAt || now - new Date(lastCreatedAt) >= EVERY_MS;

/**
 * Pure: only a run that was really held may start the next one. GitHub creates a missing environment with no wait timer,
 * and a beat that starts the next one at once would loop without a pause.
 */
export const mayBeatAgain = (ownCreatedAt, now) => now - new Date(ownCreatedAt) >= MIN_WAIT_MS;
