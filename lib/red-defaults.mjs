// Which check runs make a repository's default branch red. The fixer (a cloud task) works from this list because a cloud
// session can only open repositories it is told about by name.
import { newest } from "./merge-green.mjs";

const FAILED = new Set(["failure", "timed_out"]);

// A check that never started because of billing is not a code problem; SonarCloud on a private repository cannot pass.
export function redRuns(runs, { isPrivate }) {
  return newest(runs)
    .filter((r) => r.status === "completed" && FAILED.has(r.conclusion))
    .filter((r) => !/not started/i.test(r.output?.summary ?? r.output?.title ?? ""))
    .filter((r) => !(isPrivate && r.app?.slug === "sonarqubecloud"))
    .map((r) => r.name);
}

// history: repo -> { since, failing, fixedAt?, pr? }. A repository red now keeps its first date; one that was red and
// is not any more is fixed (pr: the merged fix pull request, when one is known).
export function updateHistory(history, red, now, prFor = () => undefined) {
  const next = { ...history };
  const redNames = new Set(red.map((r) => r.repo));
  for (const r of red) next[r.repo] = { since: next[r.repo]?.since && !next[r.repo]?.fixedAt ? next[r.repo].since : now, failing: r.failing };
  for (const [repo, h] of Object.entries(history)) {
    if (!redNames.has(repo) && !h.fixedAt) next[repo] = { ...h, fixedAt: now, pr: prFor(repo) };
  }
  return next;
}

export function reportMarkdown(history, now) {
  const rows = Object.entries(history);
  const open = rows.filter(([, h]) => !h.fixedAt).sort((a, b) => a[1].since.localeCompare(b[1].since));
  const done = rows.filter(([, h]) => h.fixedAt).sort((a, b) => b[1].fixedAt.localeCompare(a[1].fixedAt));
  const day = (t) => t.slice(0, 16).replace("T", " ");
  return [
    `# Red default branches (${day(now)} UTC)`,
    "",
    `${done.length} fixed, ${open.length} still red.`,
    "",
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
