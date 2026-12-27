/**
 * Pure: the checks that fail on a fix PR only because they fail on the default branch too, or null when the PR has a
 * failure of its own. `prFailed` and `baseFailed` are check names. A fix PR that inherits a red default branch cannot turn
 * green by itself, so the stuck alarm names the default branch's checks instead of blaming the fix
 * (flisk-restaurant-example#111, 2026-12-20).
 */
export const redBecauseOfBase = (prFailed, baseFailed) => {
  const base = new Set(baseFailed);
  const own = [...new Set(prFailed)];
  return own.length && own.every((name) => base.has(name)) ? own : null;
};

/**
 * Pure: the failed check names plus the legs of the same matrix that GitHub stopped because one of them failed (fail-fast). Which
 * leg fails first is luck: hackathon-starter#11 failed on Node 24 and its default branch on Node 26, for the same reason.
 */
export const withStoppedLegs = (failed, runs) => {
  const matrix = (name) => name.match(/^(.+) \([^()]*\)$/)?.[1];
  const broke = new Set(failed.map(matrix).filter(Boolean));
  return [...failed, ...runs.filter((r) => r.conclusion === "cancelled" && broke.has(matrix(r.name))).map((r) => r.name)];
};

/**
 * Pure: have the checks a PR inherited passed on the default branch since? `inherited` is redBecauseOfBase's answer, `runs`
 * the newest check run of each name on today's default branch. A check that still runs or is not there is no yes.
 */
export const baseRepaired = (inherited, runs) => Boolean(inherited?.length) && inherited.every((name) => {
  const same = runs.filter((r) => r.name === name);
  return same.length > 0 && same.every((r) => r.status === "completed" && r.conclusion === "success");
});
