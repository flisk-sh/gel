// The morning list: what only the owner can decide, in one issue (ADR 0034). Pure; scripts/needs-you.mjs reads and writes GitHub.
export const TITLE = "Needs you: the morning list";
const MAX = 15; // per section; the count in the heading is the whole number

// Titles come from outside contributors. In a code span a title can ping nobody and make no link. redirect.github.com keeps
// GitHub from writing "mentioned this" on every pull request in the list.
const code = (s) => `\`${String(s).replace(/[`\r\n|]+/g, " ").trim().slice(0, 100) || "(no title)"}\``;
const link = (x) => `[${x.repo.split("/")[1]}#${x.number}](${x.url.replace("https://github.com/", "https://redirect.github.com/")})`;
const age = (x, now) => Math.max(0, Math.floor((now - Date.parse(x.createdAt)) / 86_400_000));

const alarm = (title) => /^GEL (autofix|workflow|reverted|loop|deploy|merge job|ledger)|^Workers requests:/i.test(title);
/** Pure: the same alarm in many repositories is one line: "GEL workflow startup failure in o/a" and "... in o/b". */
export function groupAlarms(issues) {
  const by = new Map();
  for (const i of issues) {
    const cause = i.title.replace(/ in [\w.-]+\/[\w.-]+.*$/, "");
    by.set(cause, [...(by.get(cause) ?? []), i]);
  }
  return [...by].map(([cause, list]) => ({ cause, list })).sort((a, b) => b.list.length - a.list.length);
}

/** Pure: open pull requests and issues, as the script reads them, sorted into what the owner has to look at. */
export function sections({ prs, issues, home }) {
  const old = (a, b) => a.createdAt.localeCompare(b.createdAt);
  const held = (x) => x.labels.some((l) => /^hold$/i.test(l));
  const outside = (p) => p.fork && !p.draft && !held(p);
  return {
    decide: [
      ...prs.filter((p) => !p.fork && (p.draft || held(p))),
      ...issues.filter((i) => i.labels.some((l) => /^(ready-for-human|needs: owner decision)$/i.test(l))),
    ].sort(old),
    review: prs.filter((p) => outside(p) && p.mergeable === "MERGEABLE" && p.checks === "SUCCESS" && p.review !== "CHANGES_REQUESTED").sort(old),
    alarms: groupAlarms(issues.filter((i) => i.repo === home && alarm(i.title))),
  };
}

export const isEmpty = (s) => !s.decide.length && !s.review.length && !s.alarms.length;

const ORDER = ["blocked", "unknown", "trusted"];
/** What the ethics gate says about the open pull requests from outside. The answer only: this page is public, so the signs behind it are not on it. */
export const gateLines = (judged) => (judged?.length ? [`## The ethics gate would say (${judged.length})`, "", "It only reports for now: nothing is held or closed for it ([ADR 0120](https://github.com/flisk-sh/gel/blob/main/docs/adr/0120-pull-requests-from-outside-pass-the-ethics-gate.md)).", "",
  ...ORDER.map((a) => [a, judged.filter((j) => j.answer === a)]).filter(([, l]) => l.length).map(([a, l]) => `- **${a}** (${l.length}): ${l.slice(0, 2 * MAX).map((j) => link(j.pr)).join(", ")}${l.length > 2 * MAX ? `, and ${l.length - 2 * MAX} more` : ""}`), ""] : []);

export function body(s, { at, judged = [] }) {
  const now = Date.parse(at);
  const part = (title, list, row) => (list.length ? [`## ${title} (${list.length})`, "", ...list.slice(0, MAX).map(row), ...(list.length > MAX ? [`- and ${list.length - MAX} more`] : []), ""] : []);
  const item = (x) => `- ${link(x)} ${code(x.title)}, ${age(x, now)} days old`;
  return [
    `Written ${at.slice(0, 16).replace("T", " ")} UTC. Public repositories only.`, "",
    ...part("Your decision", s.decide, item),
    ...part("Contributors' pull requests ready for review", s.review, item),
    ...gateLines(judged),
    ...part("GEL alarms", s.alarms, (a) => `- ${code(a.cause)}: ${a.list.length === 1 ? link(a.list[0]) : `${a.list.length} repositories, for example ${link(a.list[0])}`}`),
    "What every GEL job is doing: [status.md](https://github.com/flisk-sh/gel/blob/fix-report/status.md).", "",
    "Ready means: no conflict, every reported check green, no changes requested. A workflow that still waits for approval does not show in that.", "",
    "[scripts/needs-you.mjs](https://github.com/flisk-sh/gel/blob/main/scripts/needs-you.mjs) rewrites this issue each morning and closes it when nothing is left.",
  ].join("\n");
}
