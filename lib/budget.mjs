// What keeps the list of guards short (ADR 0082, part 4): a limit for each set, and a reason on the card of each new check.
// `gel selftest` fails on a problem. Raising a limit takes an ADR.
export const LIMITS = { core: { guards: 25, checks: 100 }, house: { guards: 6, checks: 20 } };

/** The checks that were here before the rule. Nothing is added to this list: a new check says why it is needed. */
export const BEFORE = "before ADR 0082";
export const BEFORE_COUNT = 93;
/** New checks that came in before a check had to find its mistake again (ADR 0107). Nothing is added to this list either. */
const BEFORE_REPLAY = new Set(["api-errors", "api-routes", "api-shape", "api-spec", "api-sunset", "api-version", "house-rules", "mcp-address", "mcp-versions", "menu-rows", "worker-date"]);
const RISKS = ["key", "access", "data"];
const GITHUB = /^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/(?:pull|issues|commit|blob)\/\S+$/;

/** Why a check may come in: a problem as text, or null. */
export function wayIn(card) {
  const b = card.because;
  if (b === BEFORE) return null;
  if (RISKS.includes(b?.risk) && typeof b.how === "string" && b.how.trim()) return null;
  const repos = new Set((Array.isArray(b?.seen) ? b.seen : []).map((u) => GITHUB.exec(u)?.[1]).filter(Boolean));
  if (repos.size >= 2) return null;
  return `${card.name}: "because" needs the same mistake in two repositories ({"seen": [<GitHub address>, <GitHub address>]}), or a risk ({"risk": "key", "access" or "data", "how": "..."}). A mistake seen once is fixed where it is, with a test there (ADR 0082)`;
}

/** Does the card name fixes to try the check on? One that judges only the pull request itself has no file to read. A risk need not have happened. */
export function proven(card) {
  if (card.because === BEFORE || BEFORE_REPLAY.has(card.name) || card.because?.risk || card.kinds?.every((k) => k === "pull-request")) return null;
  if (Array.isArray(card.replay) && card.replay.length) return null;
  return `${card.name}: "replay" on its card names a fix of this mistake, with the commit before it, the commit after it and the files (ADR 0107). \`gel replay\` tries the check on both`;
}

/** { lines, problems }: how full each set is, and what is wrong. `cards`: every check.json. */
export function budget(cards) {
  const lines = [], problems = [];
  for (const set of [...new Set(cards.map((c) => c.set))]) {
    const mine = cards.filter((c) => c.set === set);
    const guards = new Set(mine.map((c) => c.guard)).size;
    const limit = set === "core" ? LIMITS.core : LIMITS.house;
    lines.push(`${set === "core" ? "Core" : `house ${set}`}: ${guards} of ${limit.guards} guards, ${mine.length} of ${limit.checks} checks`);
    if (guards > limit.guards) problems.push(`${set} has ${guards} guards and may have ${limit.guards}: one goes out for one that comes in`);
    if (mine.length > limit.checks) problems.push(`${set} has ${mine.length} checks and may have ${limit.checks}: one goes out for one that comes in`);
  }
  for (const c of cards) {
    const why = wayIn(c);
    if (why) problems.push(why);
    const unproven = proven(c);
    if (unproven) problems.push(unproven);
    if (c.because !== BEFORE && c.level !== "report") problems.push(`${c.name}: a new check starts with "level": "report" on its card`);
  }
  const before = cards.filter((c) => c.because === BEFORE).length;
  if (before > BEFORE_COUNT) problems.push(`${before} checks say "${BEFORE}" and there were ${BEFORE_COUNT}`);
  return { lines, problems };
}
