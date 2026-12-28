// Which check runs make a repository's default branch red. The fixer (a cloud task) works from this list because a cloud
// session can only open repositories it is told about by name.

// GitHub shows a red cross for these too; a cancelled run only needs a re-run and is named so.
const FAILED = new Set(["failure", "timed_out", "cancelled", "startup_failure"]);

// GitHub marks a commit red while any check suite holds a failed run, even when a newer suite's run of the same name
// passed (an hourly job's old failure stays on the commit). Only a re-run within its own suite replaces a run.
function perSuite(runs) {
  const last = new Map();
  for (const r of runs) {
    const key = `${r.check_suite?.id ?? ""}/${r.app?.slug ?? ""}/${r.name}`;
    if (!last.has(key) || (r.started_at ?? "") >= (last.get(key).started_at ?? "")) last.set(key, r);
  }
  return [...last.values()];
}

// Is this pull request already repairing the default branch's CI? An ordinary bug fix is not: counting every `fix(` one
// left a busy repository, which nearly always has one open, red.
export const isCiRepair = (pr) => pr.head.ref.startsWith("claude/") && (/^fix\(ci\)/.test(pr.title) || pr.head.ref.includes("-fix-main"));

// A check that never started because of billing is not a code problem; SonarCloud on a private repository cannot pass.
export function redRuns(runs, { isPrivate, statuses = [] }) {
  return perSuite(runs)
    .filter((r) => r.status === "completed" && FAILED.has(r.conclusion))
    .filter((r) => !billingBlocked(r))
    .filter((r) => !(isPrivate && r.app?.slug === "sonarqubecloud"))
    .map((r) => (r.conclusion === "cancelled" ? `${r.name} (cancelled)` : r.name))
    .concat(statuses.filter((s) => s.state === "failure" || s.state === "error").map((s) => s.context))
    .filter((name, i, all) => all.indexOf(name) === i);
}

// A head commit whose checks are still running is not green yet, so it must not count as fixed.
export const running = (runs, statuses = []) => perSuite(runs).some((r) => r.status !== "completed") || statuses.some((s) => s.state === "pending");

// A line of Trace watch (lib/trace-watch.mjs entryText), and one that a person or the monthly course run reported.
const TRACE = /^Trace group /;
// Learn's own errors start with "learn" too: only a report of a course step names the lab's command.
// Trace watch says so when our own code threw the error: most likely a bug in the repository (docs/adr/0081).
const THREW = / Our own code threw it\./;
const COURSE = /^Trace group [0-9a-f]{16}: learn .* The lab's command is in flisk-sh\/learn/;

// A line of Site watch about what a search engine (seoGaps) or a visitor (bestGaps) misses. Nothing is broken, so what is broken goes first.
// A kind of mistake that came back (lib/mistakes.mjs) is repaired already: what is asked for keeps the next one away.
// Warnings to judge (lib/to-judge.mjs) are about the checks, not about the repository.
const UNFOUND = /^Live site \S+: for (?:search engines|visitors|its next stage), |^Mistake seen again: |^Warnings to judge: |^A test fails on another day: /;
/** What of a list makes a repository red in the report. A page that is hard to find is not broken, and a mistake that came back is fixed. */
export const counted = (failing) => failing.filter((x) => !UNFOUND.test(x));

/** What is left of a repository's list while a pull request repairs its CI: that one does not fix a bug from Traces. */
export const besideRepair = (failing) => failing.filter((x) => TRACE.test(x));

const turn = (list, by) => { const n = list.length ? by % list.length : 0; return [...list.slice(n), ...list.slice(0, n)]; };

// The fixer runs once in 6 hours, takes the list from the top, 4 entries, red checks first (docs/adr/0048). An entry it cannot fix would
// starve the rest, so each run starts further on: red checks by as many as a run takes, Trace groups by 1 in each kind.
const RUN_MS = 6 * 3_600_000;
const PLACES = 4;
/**
 * { red, waiting }: what the fixer may take now, in order, and the red checks that wait for a later run. Course reports leave the list after
 * three days, so they are a kind of their own: while there is one, a place is kept for it, and while there is another Trace group, a place is
 * kept for that. Many red checks at once are normal here, and with all places theirs no bug from Traces was ever reached. The checks over that
 * are taken out of the list, not put behind it, because the fixer is told to do red checks before Trace groups.
 */
export function inTurn(red, at) {
  const run = Math.floor(Date.parse(at) / RUN_MS);
  const unfound = turn(red.filter((r) => r.failing.every((x) => UNFOUND.test(x))), run);
  const checks = red.filter((r) => r.failing.some((x) => !TRACE.test(x) && !UNFOUND.test(x)));
  const traces = red.filter((r) => !checks.includes(r) && !unfound.includes(r));
  const isCourse = (r) => r.failing.some((x) => COURSE.test(x));
  // The fixer takes at most 3 Trace groups a run, so in a repository with more the course report comes first.
  const course = turn(traces.filter(isCourse), run).map((r) => ({ ...r, failing: [...r.failing].sort((a, b) => COURSE.test(b) - COURSE.test(a)) }));
  // What our own code threw goes before the rest. It cannot keep the rest away: the fixer fixes such a group or writes down its look, and it rests.
  const threw = (r) => r.failing.some((x) => TRACE.test(x) && THREW.test(x));
  const rest = traces.filter((r) => !isCourse(r));
  const others = [...turn(rest.filter(threw), run), ...turn(rest.filter((r) => !threw(r)), run)];
  // Most sites lack something for search engines, so what is not broken has one place of its own and whatever the red checks leave.
  const kept = [course[0], others[0], unfound[0]].filter(Boolean);
  const places = PLACES - kept.length;
  const ordered = turn(checks, run * places);
  const now = kept.length ? ordered.slice(0, places) : ordered;
  const spare = unfound.slice(1, 1 + Math.max(0, places - now.length));
  return { red: [...now, ...spare, ...kept, ...course.slice(1), ...others.slice(1)], waiting: [...ordered.slice(now.length), ...unfound.slice(1 + spare.length)] };
}

// SonarCloud on a private repository fails or cancels every analysis (the plan covers public projects only), so no
// pull request can turn it green. Named apart in the report, never handed to the fixer.
export function sonarBlocked(runs, { isPrivate }) {
  if (!isPrivate) return [];
  return perSuite(runs)
    .filter((r) => r.app?.slug === "sonarqubecloud" && FAILED.has(r.conclusion))
    .map((r) => r.name)
    .filter((name, i, all) => all.indexOf(name) === i);
}

// history: repo -> { since, failing, fixedAt?, pr? }. A repository red now keeps its first date; one that was red and
// is not any more is fixed (pr: the merged fix pull request, when one is known). held: repositories not known to be green.
export function updateHistory(history, red, now, prFor = () => undefined, held = new Set()) {
  const next = { ...history };
  const redNames = new Set(red.map((r) => r.repo));
  for (const r of red) next[r.repo] = { since: next[r.repo]?.since && !next[r.repo]?.fixedAt ? next[r.repo].since : now, failing: r.failing };
  for (const [repo, h] of Object.entries(history)) {
    if (!redNames.has(repo) && !held.has(repo) && !h.fixedAt) next[repo] = { ...h, fixedAt: now, pr: prFor(repo) };
  }
  return next;
}

export function reportMarkdown(history, now, blocked = [], sonar = []) {
  const rows = Object.entries(history);
  const open = rows.filter(([, h]) => !h.fixedAt).sort((a, b) => a[1].since.localeCompare(b[1].since));
  const done = rows.filter(([, h]) => h.fixedAt).sort((a, b) => b[1].fixedAt.localeCompare(a[1].fixedAt));
  const day = (t) => t.slice(0, 16).replace("T", " ");
  return [
    `# Red default branches (${day(now)} UTC)`,
    "",
    `${done.length} fixed, ${open.length} still red${sonar.length ? `, ${sonar.length} red from the SonarCloud plan` : ""}.`,
    "",
    ...(blocked.length ? ["## Blocked by GitHub billing (only the account owner can clear this: no code change helps)", "", ...blocked.map((b) => `- ${b.repo}: ${b.checks.join(", ")}`), ""] : []),
    ...(sonar.length ? ["## Red from the SonarCloud plan (private repositories: no pull request can clear these)", "", ...sonar.map((b) => `- ${b.repo}: ${b.checks.join(", ")}`), ""] : []),
    "## Fixed",
    "",
    "| Repository | Was failing | Red since | Fixed | Pull request |",
    "|---|---|---|---|---|",
    ...done.map(([r, h]) => `| ${r} | ${h.failing.join(", ")} | ${day(h.since)} | ${day(h.fixedAt)} | ${h.pr ?? "-"} |`),
    "",
    "## Still red",
    "",
    "| Repository | Failing | Red since |",
    "|---|---|---|",
    ...open.map(([r, h]) => `| ${r} | ${h.failing.join(", ")} | ${day(h.since)} |`),
    "",
  ].join("\n");
}

// GitHub does not start a job when the account's payment failed or the spending limit is reached; the only record is an
// annotation ("The job was not started because recent account payments have failed ..."). No code change fixes that.
export const BILLING = /not started because recent account payments have failed|spending limit needs to be increased/i;
export const billingBlocked = (run) => BILLING.test([run.output?.title, run.output?.summary, ...(run.annotations ?? []).map((a) => a.message)].filter(Boolean).join(" "));
