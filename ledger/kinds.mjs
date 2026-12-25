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
export const ENDED = new Set(["done", "failed", "moved", "answered", "closed"]);

/** How long a pull request may stay in one state. One that waits for the owner may stay for ever, as long as somebody still sees it. */
export const PULL_LIMIT = { moving: 4 * 60 * MIN, queued: 2 * DAY, blocked: DAY, draft: 7 * DAY, owner: DAY };
/** A Claude chat that still has a step to do on its pull request shows a sign of life at least this often: a push, or a comment. */
export const CHAT_QUIET = 90 * MIN;
/** A chat does its pull requests one after another. So one that it left alone gets longer, but not for as long as the chat is busy elsewhere. */
export const LEFT_ALONE = 3 * 60 * MIN;
/** When a chat that waits for something is asked again. A far date in its line does not make it quiet for longer than a draft may be. */
export const waitEnd = ({ until }, sign) => Math.min(until ?? sign + DAY, sign + PULL_LIMIT.draft);
/** This many such chats, all silent and with no sign from any other for ALL_QUIET, have one cause: the account's usage limit (docs/adr/0054). */
export const TOGETHER = 3, ALL_QUIET = 60 * MIN;
/** The usage limit comes back within five hours. Claude then wakes its chats itself, spread over some minutes. */
export const LIMIT_WINDOW = 5 * 60 * MIN + 20 * MIN, WAKE_SPREAD = 30 * MIN;
// The merge job's own words for what only a person can settle (lib/merge-green.mjs, lib/merge-contributor.mjs; tests/ledger-pulls.test.mjs
// checks that they still match). Anything else it skips is for the author to fix.
const OWNER = /push record does not show|only a person merge|a person merges|hands it to a person|^labelled |someone else committed|not an agent branch|^from a fork|did not open it|this fixer may not|Dependabot is not merged here|a runtime major version|no version change found|no test or build check passed|no approval of the head|await approval|changes \.github|requires no check|required checks cannot be read|base branch changed after the approval/;
/** What the merge job said about a pull request, as a state. */
export function pullState(verdict, why) {
  if (verdict === "hold") return "queued";
  if (verdict !== "skip") return "moving";
  return why === "draft" ? "draft" : OWNER.test(why) ? "owner" : "blocked";
}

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
  // one comment, as the owner allowed (docs/adr/0061), and only in the repositories of WAKE_IN. `limit` is not in ACT: it is only watched
  "chat stalled": { first: 20 * MIN, steps: ["wake"] },
  "still silent after the limit": { first: 20 * MIN, steps: ["wake"] },
  // pull requests are only watched for now: `pull` is not in ACT
  "not merged in time": { first: 10 * MIN, steps: ["wake"] },
  "its turn did not come": { first: 10 * MIN, steps: ["wake"] },
  // a new try, and only one: a check that fails twice did not fail by chance. The hands do not know this action yet (docs/adr/0056)
  "failed by chance": { first: 45 * MIN, steps: ["rerun"] },
  "nobody fixed it": { first: 10 * MIN, steps: ["wake"] },
  "draft left behind": { first: 10 * MIN, steps: ["wake"] },
  "nobody looked at it for a day": { first: 10 * MIN, steps: ["wake"] },
  "link expires": { first: 10 * MIN, steps: ["wake", "wake"] },
};

/** The search for what merged looks back this far each time, so a few looks that failed lose nothing. */
export const BACK = 6 * 60 * MIN;
/** Comments that wake chats, in one day. So many stalls have one cause, and more comments do not cure it. */
export const WAKES_PER_DAY = 10;
/** A chat that says what it does (ledger/signals.mjs). It sends a sign of life every ten minutes, so three missing ones mean that it hangs. */
export const SIGNAL_QUIET = 30 * MIN;
/** At the limit chats are cut off within a few minutes, and again when something starts them. A sign this long after the last one means it is over. */
export const AFTER_LIMIT = 5 * MIN;
/** The budget of signals for a day. It is not the budget of the jobs in gel, so a flood of signals can't silence those. */
export const SIGNALS_PER_DAY = 5000;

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
    case "chat owes": return { state: "owes", cause: "chat stalled" };
    case "chat waiting": return { state: "waiting", cause: "what it waits for did not come" };
    case "limit suspected": return { state: "suspected", cause: "still silent after the limit" };
    case "pull moving": return { state: "moving", cause: "not merged in time" };
    case "pull queued": return { state: "queued", cause: "its turn did not come" };
    case "pull blocked": return { state: "blocked", cause: "nobody fixed it" };
    case "pull draft": return { state: "draft", cause: "draft left behind" };
    case "pull owner": return { state: "owner", cause: "nobody looked at it for a day" };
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
  // waits: nothing is wrong, so it is no alarm
  if (record.kind === "pull" && !record.cause) return { title: `${d.name}: ${d.asks ?? d.why}`, link: d.url, nothing: "It stays open.", waits: true };
  if (d.full) return { title: `${d.name}: ${record.cause}, and ${WAKES_PER_DAY} chats were woken today already`, link: d.url ?? null, nothing: "The ledger looks again tomorrow." };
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
    "chat stalled": "This pull request still needs a step from its chat, and nothing has happened here for a while. Go on with it. If it waits for something, write that in the description on a line of its own, such as `Waits for: the owner, to say if it goes live` or `Waits for: the release, until 2026-12-26T09:00Z`.",
    "still silent after the limit": "All Claude chats have been silent for hours, longer than a usage limit lasts. If you can read this, go on with the work here.",
    "check left behind": `This conversation moved, and ${n} scheduled check${n === 1 ? "" : "s"} stayed behind. Set ${n === 1 ? "it" : "them"} up again here.`,
    "check did not fire": `${n} scheduled check${n === 1 ? "" : "s"} did not run. Do the check now, and set it up again if it is gone.`,
    "link expires": "The link the owner was asked to open is about to stop working, or already did. Make a new one and ask again.",
  }[cause];
  return names ? `${say}\n\n${names}` : say;
}
