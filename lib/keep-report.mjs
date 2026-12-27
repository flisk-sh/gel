// What may go (ADR 0082, part 4, and ADR 0090): a check that applied nowhere or found nothing for 90 days, or that was wrong too often.
// Pure; scripts/keep-report.mjs reads GitHub. Numbers only, never a repository name: private repositories are counted too, and the report is public.
export const QUIET_DAYS = 90;
export const WRONG_SHARE = 0.2;
/** A share of fewer judged findings than this says nothing. */
export const MIN_JUDGED = 5;
export const KEEP_MONTHS = 24;
const DAY = 86_400_000;

/**
 * One month of run records as numbers per check: in how many repositories it ran and had something to look at, and how many findings it had.
 * `runs`: [{ repo, record }], a record as `gel run --record` writes it.
 */
export function tally(runs) {
  const checks = {};
  for (const { repo, record } of runs) {
    for (const r of record?.results ?? []) {
      const c = (checks[r.guard] ??= { ran: new Set(), applied: new Set(), findings: 0 });
      c.ran.add(repo);
      // a record from before "does not apply" says nothing about it, so it counts as applied: nothing is named for going by mistake
      if (r.applies !== false) c.applied.add(repo);
      c.findings += r.findings ?? 0;
    }
  }
  return Object.fromEntries(Object.entries(checks).map(([n, c]) => [n, { ran: c.ran.size, applied: c.applied.size, findings: c.findings }]));
}

/** The history with this look in it: one entry a month (a second look replaces the first), newest last. */
export function addMonth(history, day, checks) {
  const month = day.slice(0, 7);
  return [...(history ?? []).filter((h) => h.day.slice(0, 7) !== month), { day, checks }].sort((a, b) => (a.day < b.day ? -1 : 1)).slice(-KEEP_MONTHS);
}

/** Why each check may go: [{ check, why }]. `labels`: docs/gel-labels.json. A check with "keep" or a risk on its card stays, however quiet it is. */
export function mayGo(history, cards, labels = []) {
  const last = history.at(-1);
  if (!last) return [];
  const out = [];
  for (const card of cards) {
    const n = card.name;
    const judged = labels.filter((l) => l.guard === n && ["real", "false"].includes(l.verdict));
    const wrong = judged.filter((l) => l.verdict === "false").length;
    if (judged.length >= MIN_JUDGED && wrong / judged.length > WRONG_SHARE) out.push({ check: n, why: `${wrong} of ${judged.length} judged findings were wrong` });
    if (card.keep || card.because?.risk) continue;
    // every look of the quiet time, and one from before it began: the check was there all along
    const looks = history.filter((h) => h.checks[n]);
    const since = Date.parse(last.day) - QUIET_DAYS * DAY;
    if (!looks.length || Date.parse(looks[0].day) > since || !last.checks[n]) continue;
    const start = looks.findLast((h) => Date.parse(h.day) <= since);
    const window = looks.filter((h) => h.day >= start.day).map((h) => h.checks[n]);
    if (window.every((c) => c.applied === 0)) out.push({ check: n, why: `applied nowhere for ${QUIET_DAYS} days` });
    else if (window.every((c) => c.findings === 0)) out.push({ check: n, why: `found nothing for ${QUIET_DAYS} days` });
  }
  return out;
}

export function markdown(history, cards, labels, { day, repos, unread = 0 }) {
  const last = history.at(-1)?.checks ?? {}, going = mayGo(history, cards, labels);
  const rows = cards.map((c) => c.name).sort((a, b) => a.localeCompare(b)).map((n) => `| ${n} | ${last[n]?.applied ?? 0} of ${last[n]?.ran ?? 0} | ${last[n]?.findings ?? 0} | ${going.filter((g) => g.check === n).map((g) => g.why).join(", ") || "stays"} |`);
  return [
    "# What GEL's checks did, and what may go",
    "",
    `${day}: the run records of ${repos} repositories, last 30 days.${unread ? ` ${unread} records could not be read.` : ""} Written by \`scripts/keep-report.mjs\`. It proposes; a person removes a check, in a pull request ([ADR 0090](https://github.com/flisk-sh/gel/blob/main/docs/adr/0090-a-monthly-report-names-the-checks-that-may-go.md)).`,
    "",
    history.length < 4 ? `A check can be named as quiet after ${QUIET_DAYS} days of looks. There ${history.length === 1 ? "is one look" : `are ${history.length} looks`} so far.` : `${going.length} may go.`,
    "",
    "| check | applied in | findings | |",
    "| --- | --- | --- | --- |",
    ...rows,
    "",
  ].join("\n");
}
