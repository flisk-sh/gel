// What GEL's fixers did, in numbers: found, proposed, merged, turned down, reverted. Pure; scripts/fix-report.mjs reads GitHub.
// Counts only, never a repository name: private repositories are counted too, and the report is public.
import { firstTry } from "./first-try.mjs";
import { SANDBOXES } from "./sandbox.mjs";

const BRANCH = "gel/fix-";
export const KEEP_DAYS = 90;

const share = (a, b) => (b ? `${Math.round((100 * a) / b)}%` : "-");

/**
 * Findings per fixer today, from Cilytics' data.json; null when that could not be read, which is not the same as none.
 * A sandbox's findings are planted and stay, so they are not work that is left.
 */
export function findingsNow(data, fixers) {
  if (!Array.isArray(data?.repos)) return null;
  const out = Object.fromEntries(fixers.map((f) => [f, { repos: 0, findings: 0 }]));
  for (const r of data.repos.filter((x) => !x.archived && !x.fork && !SANDBOXES.has(x.name))) {
    for (const g of r.gel?.guards ?? []) if (out[g.guard] && g.findings > 0) { out[g.guard].repos++; out[g.guard].findings += g.findings; }
  }
  return out;
}

/**
 * Did one of these merged reverts undo this pull request? GitHub's button writes `Revert "<title>"`; a person or an agent writes
 * "revert: ... (#303)", which was missed: gel#303 broke main, was undone ten minutes later and still counted as a success.
 */
export const undoneBy = (pr, reverts) => reverts.some((r) => r.repo === pr.repo
  && (r.title === `Revert "${pr.title}"` || (/^revert\b/i.test(r.title) && [...r.title.matchAll(/#(\d+)/g)].some((m) => Number(m[1]) === pr.number))));

/** The report's rows. prs: of the loop, as `fromNode` in lib/first-try.mjs gives them; reverts: [{ repo, title }], merged; stuck: open alarm titles. */
export function rows({ fixers, prs, reverts, stuck, now, before }) {
  return fixers.map((fixer) => {
    const mine = prs.filter((p) => p.headRefName === `${BRANCH}${fixer}`);
    const count = (s) => mine.filter((p) => p.state === s).length;
    const was = before?.[fixer], is = now?.[fixer];
    return {
      fixer,
      repos: is?.repos ?? null,
      findings: is?.findings ?? null,
      change: is && was !== undefined && was !== null ? is.findings - was : null,
      proposed: mine.length,
      merged: count("MERGED"),
      firstTry: mine.filter((p) => firstTry(p) && !undoneBy(p, reverts)).length,
      open: count("OPEN"),
      turnedDown: count("CLOSED"),
      reverted: mine.filter((p) => p.state === "MERGED" && undoneBy(p, reverts)).length,
      stuck: stuck.filter((t) => t.startsWith(`GEL autofix stuck: ${fixer} in `)).length,
    };
  });
}

/** One entry a day (a second run replaces the first), newest last, the last KEEP_DAYS days. */
export function addDay(history, day, now) {
  const findings = Object.fromEntries(Object.entries(now ?? {}).map(([f, v]) => [f, v.findings]));
  return [...(history ?? []).filter((h) => h.day !== day), ...(now ? [{ day, findings }] : [])].sort((a, b) => (a.day < b.day ? -1 : 1)).slice(-KEEP_DAYS);
}

/** The findings of the newest day at least `days` before `day`, or null while the history is shorter. */
export function daysAgo(history, day, days) {
  const limit = new Date(Date.parse(day) - days * 86_400_000).toISOString().slice(0, 10);
  return (history ?? []).filter((h) => h.day <= limit).at(-1)?.findings ?? null;
}

export function markdown(list, { at, days }) {
  const n = (v) => (v === null ? "-" : String(v));
  const signed = (v) => (v === null ? "-" : v > 0 ? `+${v}` : String(v));
  const done = (r) => r.merged + r.turnedDown;
  const total = (k) => list.reduce((a, r) => a + r[k], 0);
  const worse = list.filter((r) => r.reverted || r.change > 0);
  const order = [...list].sort((a, b) => (b.findings ?? -1) - (a.findings ?? -1) || (a.fixer < b.fixer ? -1 : 1));
  return [
    "# What GEL's fixers did",
    "",
    `Pull requests of the last ${days} days. Written ${at} by \`scripts/fix-report.mjs\`.`,
    "",
    `**${total("merged")} of ${total("proposed")} fixes merged (${share(total("merged"), total("proposed"))}), ${total("turnedDown")} closed without merging, ${total("open")} open, ${total("reverted")} reverted.**`,
    "",
    `**${total("firstTry")} of the ${total("merged") + total("turnedDown")} finished ones were right the first time (${share(total("firstTry"), total("merged") + total("turnedDown"))}).** The others were closed, undone, or merged after a reviewer asked for a change, somebody else added a commit or GEL built them again.`,
    "",
    "| Fixer | Findings left | In 7 days | Repos | Proposed | Merged | First try | Closed | Open | Reverted | Stuck |",
    "|---|---|---|---|---|---|---|---|---|---|---|",
    ...order.map((r) => `| \`${r.fixer}\` | ${n(r.findings)} | ${signed(r.change)} | ${n(r.repos)} | ${r.proposed} | ${r.merged} | ${share(r.firstTry, done(r))} | ${r.turnedDown} | ${r.open} | ${r.reverted} | ${r.stuck} |`),
    "",
    worse.length ? `Look at: ${worse.map((r) => `\`${r.fixer}\` (${[r.reverted ? `${r.reverted} reverted` : "", r.change > 0 ? `${r.change} more findings than 7 days ago` : ""].filter(Boolean).join(", ")})`).join("; ")}.` : list.some((r) => r.change !== null) ? "Nothing was reverted and no fixer has more findings than 7 days ago." : "Nothing was reverted. The 7-day change needs a week of history first.",
    "",
    "Findings come from Cilytics, which shows public repositories. A closed pull request is one a person or GEL itself took back.",
    "",
  ].join("\n");
}
