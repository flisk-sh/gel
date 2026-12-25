// What each kind of work waits for, what it means when that does not come, and how it is repaired (docs/adr/0053). Pure: no clock,
// no storage, no network. ledger/engine.mjs runs these rules.
const MIN = 60_000;
export const DAY = 24 * 60 * MIN;

/** A run holds its slot this long at most, unless the event names its own limit. */
export const RUN_LIMIT = 40 * MIN;
/** A run waits in line for one that hangs, and then for the repair of it. */
export const LINE_LIMIT = 75 * MIN;
/** The event of the run that took the place comes a little after the one of the run it pushed out. Each is sent by a job of its own. */
export const LOST_GRACE = 2 * MIN;
/** A thread shows a sign of life at least this often while its turn runs. */
export const TURN_LEASE = 20 * MIN;
/** A run that was started in place of a lost one, and was lost too, this many times: a person looks. */
export const MAX_CHAIN = 3;

/** States that are over. Every other state must have a deadline. */
export const ENDED = new Set(["done", "failed", "moved", "answered"]);

/**
 * One list of repairs for each cause, tried in order. `action` is carried out by ledger/hands.mjs, which looks again before it acts.
 * `first` is how long the first try has to show an effect; each later try has twice as long as the one before.
 */
export const REPAIRS = {
  "timer late": { first: 5 * MIN, steps: ["start", "start", "start"] },
  "run hung": { first: 5 * MIN, steps: ["cancel", "force-cancel"] },
  "run waits too long": { first: 5 * MIN, steps: ["look", "look"] },
  "run lost": { first: 5 * MIN, steps: ["start", "start", "start"] },
  "no sign of life": { first: 10 * MIN, steps: ["wake", "wake"] },
  "stopped with nothing to wait for": { first: 10 * MIN, steps: ["wake", "wake"] },
  "what it waits for did not come": { first: 10 * MIN, steps: ["wake", "wake"] },
  "check left behind": { first: 15 * MIN, steps: ["wake", "wake"] },
  "check did not fire": { first: 15 * MIN, steps: ["wake", "wake"] },
  "link expires": { first: 10 * MIN, steps: ["wake", "wake"] },
};

/** The state and the cause a record gets when its deadline passes in a healthy state. */
export function expire(record) {
  switch (`${record.kind} ${record.state}`) {
    case "timer armed": return { state: "late", cause: "timer late" };
    case "run running": return { state: "running", cause: "run hung" };
    case "run waiting": return { state: "waiting", cause: "run waits too long" };
    case "run lost": return { state: "lost", cause: "run lost" };
    case "thread working": return { state: "working", cause: "no sign of life" };
    case "thread waiting": return { state: "waiting", cause: "what it waits for did not come" };
    case "check armed": return { state: "late", cause: "check did not fire" };
    case "approval asked": return { state: "renewing", cause: "link expires" };
    default: throw new Error(`no rule for a ${record.kind} that is ${record.state}`);
  }
}

/** When to ask for a new link: half an hour before the old one stops, or in the last quarter of a short life. */
export const renewAt = (asked, expires) => expires - Math.min(30 * MIN, (expires - asked) / 4);

/** A full run does the work of any other run in its slot; a smaller one only that of its own kind. */
export const covers = (a, b) => a.scope === "full" || a.scope === b.scope;

/** What the owner reads. Never more than one line, and never a link that no longer works. */
export function inboxLine(record) {
  const d = record.data;
  if (record.kind === "approval") {
    return record.state === "expired"
      ? { title: `${d.title} (the link expired)`, link: d.where ?? null, nothing: d.nothing }
      : { title: d.title, link: d.link, expires: d.expires, nothing: d.nothing };
  }
  return { title: `${d.name ?? record.id}: ${record.cause}, and the repair did not help`, link: d.url ?? null, nothing: "The ledger tries again tomorrow." };
}

/** What a thread is told. A pull request can be public, so names are left out unless every record says it is public. */
export function wakeText(records) {
  const { cause } = records[0];
  const names = records.every((r) => r.public) ? records.map((r) => `- ${r.data.name ?? r.data.title ?? r.id}`).join("\n") : "";
  const n = records.length;
  const say = {
    "no sign of life": "The last turn here ended without a result. Go on with the work, or say what it waits for.",
    "stopped with nothing to wait for": "Work is left here and nothing is set to continue it. Go on with it, or say what it waits for.",
    "what it waits for did not come": "What this work waited for did not come in time. Look at it again and go on.",
    "check left behind": `This conversation moved, and ${n} scheduled check${n === 1 ? "" : "s"} stayed behind. Set ${n === 1 ? "it" : "them"} up again here.`,
    "check did not fire": `${n} scheduled check${n === 1 ? "" : "s"} did not run. Do the check now, and set it up again if it is gone.`,
    "link expires": "The link the owner was asked to open is about to stop working, or already did. Make a new one and ask again.",
  }[cause];
  return names ? `${say}\n\n${names}` : say;
}
