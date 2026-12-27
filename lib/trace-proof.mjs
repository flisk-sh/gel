// What happens to an error group of Flisk Traces after somebody dealt with it (docs/adr/0081): how long a look rests it, and when a merged fix
// counts as proven. Pure; lib/trace-watch.mjs uses it, scripts/trace-watch.mjs reads GitHub.
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** Branch where the fixer writes what it found when it changed nothing: `<group id>.json`, { at, verdict, as?, pr? }. Never a reason: gel is public. */
export const LOOKS = "trace-looks";
// How many days a verdict rests a group whose error is still seen. "repaired" has no rest: the error must not be seen again at all.
const RESTS_DAYS = { repaired: 0, unclear: 3, outside: 14, "needs-owner": 14 };
/** "same": another group has the same cause, and `as` names it. This group then follows the fix or the look of that one. */
export const VERDICTS = [...Object.keys(RESTS_DAYS), "same"];
// It takes a while from a merge to the live site: an error in that time is one of the old version.
export const DEPLOY_MS = HOUR;
// A rested error that became this much more frequent is looked at again before its rest is over.
const LOUDER = { times: 2, more: 20 };

const ID = /^[0-9a-f]{16}$/;
// The merged pull request that a "repaired" look names. Only ours: a merge elsewhere says nothing about our sites.
const PULL = /^https:\/\/github\.com\/flisk-sh\/[A-Za-z0-9._-]{1,100}\/pull\/[1-9]\d{0,6}$/;
const TIME = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/;

/** The file of a look, checked: { at, verdict, as?, pr? }, or null for anything else. A look from the future would rest a group for ever. */
export function lookOf(text, id, now) {
  let d;
  try { d = JSON.parse(text); } catch { return null; }
  if (!TIME.test(d?.at) || !(Date.parse(d.at) <= now + HOUR) || !VERDICTS.includes(d.verdict)) return null;
  if (d.verdict !== "same") return { at: d.at, verdict: d.verdict, ...(d.verdict === "repaired" && typeof d.pr === "string" && PULL.test(d.pr) && { pr: d.pr }) };
  return ID.test(d.as) && d.as !== id ? { at: d.at, verdict: "same", as: d.as } : null;
}

/** Does the look still rest the group? f: facts of the group. before: how many events it had when the look was first seen. */
export function rests(look, f, before, now) {
  if (Date.parse(f.last) <= Date.parse(look.at) + DEPLOY_MS) return true;
  if (f.count >= LOUDER.times * before && f.count - before >= LOUDER.more) return false;
  return now - Date.parse(look.at) < (RESTS_DAYS[look.verdict] ?? 0) * DAY;
}

/**
 * How long an error has to stay away after its fix: three times its usual pause, at least a day and at most a week. An error of once in two
 * days that is quiet for a day proves nothing. One event has no usual pause: a week.
 */
export function proofMs(f, mergedAt) {
  if (!f || f.count < 2) return 7 * DAY;
  const pause = Math.max(0, Math.min(Date.parse(f.last), Date.parse(mergedAt)) - Date.parse(f.first)) / (f.count - 1);
  return Math.min(7 * DAY, Math.max(DAY, 3 * pause));
}

/** A merged fix or revert: "back" (the error was seen on the new version), "checking" until a time, or "proven". */
export function afterMerge(f, mergedAt, now) {
  const live = Date.parse(mergedAt) + DEPLOY_MS;
  if (f && Date.parse(f.last) > live) return { is: "back" };
  const until = live + proofMs(f, mergedAt);
  return { is: now >= until ? "proven" : "checking", until: new Date(until).toISOString() };
}

/** How the groups of trace-watch.json stand, in one line. Only `fixed` and `reverted` are the work of GEL; `stopped` went quiet by itself or with an unrelated change. */
export function score(groups) {
  const all = Object.values(groups ?? {});
  const n = (test) => all.filter((g) => test(g)).length;
  return {
    fixed: n((g) => g.status === "done" && g.how === "fixed"),
    reverted: n((g) => g.status === "done" && g.how === "reverted"),
    checking: n((g) => g.status === "checking"),
    fixing: n((g) => g.status === "fixing" || g.status === "reverting"),
    waiting: n((g) => g.status === "open"),
    came_back: n((g) => g.status === "open" && Boolean(g.again)),
    looked: n((g) => g.status === "looked"),
    needs_owner: n((g) => g.status === "looked" && g.verdict === "needs-owner"),
    stopped: n((g) => g.status === "quiet" || (g.status === "done" && g.how === "stopped after a merge")),
  };
}
export const scoreLine = (s) => `Trace groups: ${s.fixed} fixed and proven, ${s.reverted} undone by a revert, ${s.checking} merged and being checked, ${s.fixing} with an open pull request, ${s.waiting} waiting (${s.came_back} came back after a fix), ${s.looked} looked at without a change (${s.needs_owner} need the owner), ${s.stopped} stopped without a fix of ours`;

export const OWNER_TITLE = "GEL loop: errors in Traces that need the owner";
/** The text of that issue, or null when there is none. Facts only: the reason stands in the last lines of the fixer's run. */
export function ownerIssue(groups) {
  const rows = Object.entries(groups).filter(([, g]) => g.status === "looked" && g.verdict === "needs-owner").sort(([a], [b]) => a.localeCompare(b));
  if (!rows.length) return null;
  return [
    "The cloud fixer looked at these errors. The cause is clear, and removing it is a choice for the owner, such as a key, a limit or a price.", "",
    ...rows.map(([id, g]) => `- ${g.repo}: group \`${id}\`, looked at ${g.lookedAt.slice(0, 10)}`), "",
    "The error itself is on https://traces.flisk.si, behind the admin sign-in. Mark the group there as fixed or ignored, and it leaves this list. This issue closes itself when none is left. Why it exists: docs/adr/0081.",
  ].join("\n");
}
