// A GEL fix PR with a red check never auto-merges, and the loop used to skip it as "already open" for ever.
// It is rebuilt from today's default branch instead, as long as every commit on it is the loop's own.
import { changesRequested } from "./reviews.mjs";
export const LOOP_AUTHOR = "GEL autofix";
// Every loop commit also names the flisk-gel account as co-author (lib/credit.mjs), so GitHub lists it among a commit's authors.
// Without it here no PR ever counted as "only the loop's own", and neither a red nor a conflicting PR was rebuilt.
export const LOOP_AUTHORS = new Set([LOOP_AUTHOR, "flisk-gel", "flisk-gel[bot]"]);

export const isRed = (pr) => (pr?.statusCheckRollup ?? []).some((c) => ["FAILURE", "TIMED_OUT", "ERROR"].includes(c.conclusion || c.state));

/**
 * Would pushing the rebuild only rerun the same red checks? Only when it has the same files AND sits on the same default
 * branch commit: after the default branch moves, a PR that was red because the branch was broken can pass.
 */
export const rebuildChangesNothing = ({ sameFiles, oldBase, newBase }) => sameFiles && oldBase === newBase;

const onlyLoop = (pr) => (pr?.commits ?? []).length > 0 && pr.commits.every((c) => c.authors?.length && c.authors.every((a) => LOOP_AUTHORS.has(a.name)));

// A conflict with the default branch is the same: GEL's conflict job does not resolve workflow or lock files, which is all an
// install fix touches, so flisk-inference#209 sat DIRTY for a day while the loop said "already open".
export const isConflicting = (pr) => pr?.mergeable === "CONFLICTING" || pr?.mergeStateStatus === "DIRTY";

export const isRebuildable = (pr) => (isRed(pr) || isConflicting(pr)) && onlyLoop(pr);

// A reviewer requested changes on a PR nobody but the loop wrote on: the loop may build it again with today's rules.
export const isRejected = (pr) => changesRequested(pr) && onlyLoop(pr);

/** Ask who requested changes to look at the rebuilt PR. `gh(args)` runs gh. Returns what happened, never throws. */
export function askAgain(gh, repo, url, pr) {
  const who = (pr?.latestReviews ?? []).filter((r) => r.state === "CHANGES_REQUESTED" && r.author?.login).map((r) => r.author.login);
  if (!who.length) return "no reviewer to ask again";
  try { gh(["api", "-X", "POST", `repos/${repo}/pulls/${url.split("/").pop()}/requested_reviewers`, ...who.flatMap((w) => ["-f", `reviewers[]=${w}`])]); return `asked ${who.join(", ")} to review again`; }
  catch (e) { return `could not ask ${who.join(", ")} again: ${String(e?.stderr ?? e?.message ?? e).split("\n")[0]}`; }
}
