// A GEL fix PR with a red check never auto-merges, and the loop used to skip it as "already open" for ever.
// It is rebuilt from today's default branch instead, as long as every commit on it is the loop's own.
export const LOOP_AUTHOR = "GEL autofix";

export function isRebuildable(pr) {
  const red = (pr?.statusCheckRollup ?? []).some((c) => ["FAILURE", "TIMED_OUT", "ERROR"].includes(c.conclusion || c.state));
  const commits = pr?.commits ?? [];
  return red && commits.length > 0 && commits.every((c) => c.authors?.length && c.authors.every((a) => a.name === LOOP_AUTHOR));
}
