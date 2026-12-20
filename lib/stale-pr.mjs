// A GEL fix PR with a red check never auto-merges, and the loop used to skip it as "already open" for ever.
// It is rebuilt from today's default branch instead, as long as every commit on it is the loop's own.
export const LOOP_AUTHOR = "GEL autofix";

export const isRed = (pr) => (pr?.statusCheckRollup ?? []).some((c) => ["FAILURE", "TIMED_OUT", "ERROR"].includes(c.conclusion || c.state));

/**
 * Would pushing the rebuild only rerun the same red checks? Only when it has the same files AND sits on the same default
 * branch commit: after the default branch moves, a PR that was red because the branch was broken can pass.
 */
export const rebuildChangesNothing = ({ sameFiles, oldBase, newBase }) => sameFiles && oldBase === newBase;

export function isRebuildable(pr) {
  const commits = pr?.commits ?? [];
  return isRed(pr) && commits.length > 0 && commits.every((c) => c.authors?.length && c.authors.every((a) => a.name === LOOP_AUTHOR));
}
