// Which open issues an agent should work on next, per repository. The issue-closing cloud tasks work from this list
// because a cloud session can only open repositories it is told about by name (same reason as red-defaults.mjs).

import { TITLE as MORNING_LIST } from "./needs-you.mjs";

// Labels that take an issue out of the queue: somebody decided it is not for an agent, or it waits for an answer.
const SKIP_LABELS = new Set(["wontfix", "hold", "needs-info", "needs: owner decision", "blocked: external", "duplicate", "invalid", "question"]);

// "Find 10 bugs: ..." issues are tasks for people who hunt bugs. They are not fixable; they are done once enough bugs
// name them ("Found in bug hunt #N").
export const isHunt = (issue) => /^find \d+ bugs\b/i.test(issue.title ?? "");

// 0 is first. Reads "P0" and "priority: P2"; an issue without one goes after P3.
export function priority(issue) {
  for (const l of issue.labels ?? []) {
    const m = /^(?:priority:\s*)?P([0-4])$/i.exec(typeof l === "string" ? l : l.name);
    if (m) return Number(m[1]);
  }
  return 5;
}

const names = (issue) => (issue.labels ?? []).map((l) => (typeof l === "string" ? l : l.name));

// Issue numbers that an open claude/ pull request already closes.
export function claimed(pulls) {
  const out = new Set();
  for (const p of pulls) {
    if (!String(p.head?.ref ?? "").startsWith("claude/")) continue;
    for (const m of `${p.title ?? ""}\n${p.body ?? ""}`.matchAll(/\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s+#(\d+)/gi)) out.add(Number(m[1]));
  }
  return out;
}

// The issue-closing task puts this in the comment on an issue it could not fix.
export const GAVE_UP = "<!-- issue-agent: gave up -->";

// Such an issue stays open, so left in the queue it would sit at the top and use up every run. commentsOf(number) reads
// the issue's comments; only as many issues are read as it takes to fill the queue.
export function setAside(candidates, commentsOf, limit = 20) {
  const work = [];
  let aside = 0;
  for (const c of candidates) {
    if (work.length >= limit) break;
    if (commentsOf(c.number).some((x) => (x.body ?? "").includes(GAVE_UP))) aside++;
    else work.push(c);
  }
  return { work, aside };
}

// issues: the repository's open issues as the REST API returns them (pull requests included: they are dropped here).
// Lowest priority number first, then "ready-for-agent", then the oldest.
export function queue(issues, pulls = [], { limit = 20 } = {}) {
  const taken = claimed(pulls);
  return issues
    .filter((i) => !i.pull_request && i.title !== MORNING_LIST && !isHunt(i) && !taken.has(i.number))
    .filter((i) => !names(i).some((l) => SKIP_LABELS.has(l.toLowerCase())))
    .sort((a, b) => priority(a) - priority(b) || Number(names(b).includes("ready-for-agent")) - Number(names(a).includes("ready-for-agent")) || a.number - b.number)
    .slice(0, limit)
    .map((i) => ({ number: i.number, title: i.title, labels: names(i), priority: priority(i), author: i.user?.login, created: i.created_at?.slice(0, 10) }));
}

// Bug hunts that have produced enough bugs: the hunt's own number is named by `want` other issues ("Found in bug hunt #N").
export function finishedHunts(issues, { want = 10 } = {}) {
  const found = new Map();
  for (const i of issues.filter((x) => !x.pull_request)) {
    const m = /bug hunt #(\d+)/i.exec(i.body ?? "");
    if (m) found.set(Number(m[1]), (found.get(Number(m[1])) ?? 0) + 1);
  }
  return issues.filter((i) => !i.pull_request && isHunt(i) && (found.get(i.number) ?? 0) >= want).map((i) => ({ number: i.number, title: i.title, bugs: found.get(i.number) }));
}

export function reportMarkdown(repos, now) {
  const day = (t) => t.slice(0, 16).replace("T", " ");
  const total = repos.reduce((n, r) => n + r.open, 0);
  const queued = repos.reduce((n, r) => n + r.queued, 0);
  return [
    `# Open issues (${day(now)} UTC)`,
    "",
    `${total} open issues in ${repos.length} repositories; ${queued} are in the queues below (at most 20 each).`,
    "",
    "| Repository | Open | In queue | Taken by an open PR | Hunts to close |",
    "|---|---|---|---|---|",
    ...[...repos].sort((a, b) => b.open - a.open).map((r) => `| ${r.repo} | ${r.open} | ${r.queued} | ${r.taken} | ${r.hunts.length} |`),
    "",
  ].join("\n");
}

// GitHub answers 502 and 503 now and then; a lister that dies on one publishes nothing for 3 hours.
export function retry(fn, { tries = 4, wait = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms) } = {}) {
  for (let i = 1; ; i++) {
    try { return fn(); } catch (e) {
      if (i >= tries || !/\b(5\d\d)\b|ETIMEDOUT|ECONNRESET|rate limit/i.test(String(e.stderr ?? e.message))) throw e;
      wait(2000 * i);
    }
  }
}
