// Is the merge job (merge-green.yml) alive, and does it keep up (docs/adr/0052)? Pure: scripts/merge-health.mjs reads GitHub and acts.
// The heartbeat starts the job and the job merges. Neither notices when the other stops, or when a run hangs in the only slot.
const MIN = 60_000;
export const MERGE = "merge-green.yml";
export const BEAT = "heartbeat.yml";
export const TITLE = "GEL merge job is stuck";
/** A run stays 30 minutes and ends its last pass a few minutes later. Its own job limit is 45. */
export const HUNG_MS = 40 * MIN;
/** GitHub's own limit has passed and a normal cancel did not end it. */
export const FORCE_MS = 55 * MIN;
/** Two beats and a little: the heartbeat starts a full run every 15 minutes. */
export const LATE_MS = 35 * MIN;
/** A beat is held 15 minutes, then waits for a runner. Shorter, and a missing wait timer would become a loop. */
export const BEAT_MS = 25 * MIN;
/** A green pull request that waits this long gets a merge run of its own accord, and after twice as long an alarm. */
export const WAIT_MS = 30 * MIN;
export const ALARM_MS = 60 * MIN;
/** No merge run finished well for this long. */
export const DEAD_MS = 90 * MIN;

const age = (at, now) => now - Date.parse(at);
const minutes = (ms) => `${Math.round(ms / MIN)} minutes`;
const isFull = (r) => r.event !== "workflow_run";
const cancelled = (r) => r.conclusion === "cancelled";

/**
 * runs, beats: the newest runs of the two workflows, newest first. A run that is not completed has `since`, the time its job got the
 * slot, or null while it waits in line. ready: pull requests the merge job would take now, { url, since }.
 * Returns { cancel: [{ id, force, why }], start: [{ file, why }], alarm: [text] }.
 */
export function judge({ runs = [], beats = [], ready = [], now }) {
  const cancel = [], start = [], alarm = [];
  const open = runs.filter((r) => r.status !== "completed");
  const working = open.filter((r) => r.since);
  for (const r of working) {
    const ms = age(r.since, now);
    if (ms > HUNG_MS) cancel.push({ id: r.id, force: ms > FORCE_MS, why: `it holds the only slot for ${minutes(ms)}` });
  }
  const late = ready.filter((p) => age(p.since, now) > WAIT_MS);
  // A healthy run at work takes what is green by itself, and one that waits in line follows a run that ends or is cancelled.
  if (open.length === cancel.length) {
    // a cancelled run merged nothing, and a run after a dogfood run may have stayed for gel alone
    const last = runs.find((r) => isFull(r) && !cancelled(r) && !cancel.some((c) => c.id === r.id));
    if (cancel.length) start.push({ file: MERGE, why: "the run in the slot hung, and none waits behind it" });
    else if (!last || age(last.created_at, now) > LATE_MS) start.push({ file: MERGE, why: last ? `the last full run started ${minutes(age(last.created_at, now))} ago` : "no full run is on record" });
    else if (late.length) start.push({ file: MERGE, why: `${late.length} green pull request(s) wait longer than ${minutes(WAIT_MS)}` });
  }
  if (beats.every((b) => b.status === "completed") && (!beats.length || age(beats[0].created_at, now) > BEAT_MS)) start.push({ file: BEAT, why: "no beat is waiting, so nothing starts the merge job on time" });

  const good = runs.find((r) => r.status === "completed" && r.conclusion === "success");
  if (!good || age(good.updated_at, now) > DEAD_MS) alarm.push(good ? `No merge run finished well for ${minutes(age(good.updated_at, now))}.` : "No merge run on record finished well.");
  for (const p of ready.filter((x) => age(x.since, now) > ALARM_MS)) alarm.push(`${p.url.replace("https://github.com/", "https://redirect.github.com/")} is ready to merge for ${minutes(age(p.since, now))}.`);
  return { cancel, start, alarm };
}

/** The pull requests a dry run of scripts/merge-green.mjs would merge, or bring up to main to merge them. */
export const readyUrls = (out) => [...out.matchAll(/^(?:merge|update) +(https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/pull\/\d+) /gm)].map((m) => m[1]);

// What makes a pull request ready besides its checks: gel#641 was green long before it left draft.
const OPENS = ["ready_for_review", "unlabeled", "review_dismissed", "reviewed", "base_ref_changed", "reopened"];
/** Since when a ready pull request waits: 10 minutes after its last push (SETTLE_MS), its last check, or what released it. */
export function readySince({ createdAt, pushedAt, checks = [], timeline = [], settleMs }) {
  const times = [Date.parse(createdAt) + settleMs, Date.parse(pushedAt) + settleMs, ...checks.map((c) => Date.parse(c.completed_at)), ...timeline.filter((e) => OPENS.includes(e.event)).map((e) => Date.parse(e.created_at ?? e.submitted_at))];
  return new Date(Math.max(...times.filter(Number.isFinite))).toISOString();
}

/** The issue's text. did: what this check did about it. */
export const body = ({ alarm, did, now }) => [
  `Written ${new Date(now).toISOString().slice(0, 16).replace("T", " ")} UTC. Public repositories only.`, "",
  ...alarm.map((a) => `- ${a}`), "",
  "## What GEL did", "", ...(did.length ? did.map((d) => `- ${d}`) : ["- Nothing: a merge run is at work or waits in line."]), "",
  "## If this stays open", "",
  "1. Read the log of the newest run of [Merge green agent PRs](https://github.com/flisk-sh/gel/actions/workflows/merge-green.yml). It has one line per pull request, with the reason.",
  "2. A run that fails at the step \"GEL token\" has lost the GEL App's key: that is the owner's to fix. Any other failure is a bug in the job.",
  "3. The repository variable `GEL_PAUSE` set to `1` stops the job and this check.", "",
  "This issue closes itself once a merge run finished well and nothing waits longer than an hour. Why it exists: docs/adr/0052.",
].join("\n");
