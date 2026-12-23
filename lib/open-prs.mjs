// Which open pull requests need an agent, per repository, and why. The PR cloud tasks work from this list because a cloud
// session can only open repositories it is told about by name (same reason as red-defaults.mjs and open-issues.mjs).
import { newest } from "./merge-green.mjs";

const FAILED = new Set(["failure", "timed_out", "cancelled", "action_required"]);
export const DAY_MS = 24 * 60 * 60_000;
export const ASKED = "<!-- pr-agent: asked -->"; // the cloud task puts this in the comment where it asks a contributor for a change

// contributor: a fork (the merge-green job merges those only once approved, docs/adr/0032); dependabot and gel: bots; own: a branch of the repository.
export function kind(pr) {
  const login = pr.user?.login;
  if (login === "dependabot[bot]") return "dependabot";
  if (login === "flisk-gel[bot]") return "gel";
  if (!pr.head?.repo || pr.head.repo.full_name !== pr.base?.repo?.full_name) return "contributor";
  return "own";
}

// Dependabot semver majors stay open on purpose (lib/merge-green.mjs dependabotHold); this job decides them.
export const isMajor = (title) => {
  const m = /from v?(\d+)[.\w-]* to v?(\d+)/i.exec(title ?? "");
  return !!m && m[1] !== m[2];
};

export const failingChecks = (runs) => newest(runs).filter((r) => r.status === "completed" && FAILED.has(r.conclusion)).map((r) => r.name);

// pr: the pull request as `pulls/{n}` returns it; runs: its head commit's check runs; comments: its issue comments.
export function describe(pr, runs, comments, now) {
  const asked = comments.filter((c) => (c.body ?? "").includes(ASKED)).map((c) => c.created_at).sort().at(-1) ?? null;
  const failing = failingChecks(runs);
  const k = kind(pr);
  return {
    number: pr.number, title: pr.title, kind: k, author: pr.user?.login, branch: pr.head?.ref, base: pr.base?.ref,
    draft: !!pr.draft, labels: (pr.labels ?? []).map((l) => l.name), created: pr.created_at?.slice(0, 10), ageDays: Math.floor((now - Date.parse(pr.created_at)) / DAY_MS), ageHours: Math.floor((now - Date.parse(pr.created_at)) / 3_600_000),
    state: pr.mergeable_state, failing, files: pr.changed_files, additions: pr.additions, deletions: pr.deletions, maintainerCanModify: !!pr.maintainer_can_modify,
    major: k === "dependabot" && isMajor(pr.title), asked,
  };
}

// Our fix for a red default branch that is red itself. The fixer skips a repository with such a pull request open, so
// until it is unstuck the branch stays red.
export const urgent = (d) => d.kind === "own" && /^fix(\(|:)/.test(d.title) && d.failing.length > 0;

// Does an agent have anything to do? Contributor PRs always (the merge job takes only approved forks). Our own and bot PRs
// after two hours with a failed check (the session that opened one has ended by then), otherwise once they have sat a
// day without merging, so the merge, conflict and autofix jobs get their turn first.
export function needsAgent(d) {
  if (d.draft || d.labels.includes("hold")) return false;
  if (d.kind === "contributor") return true;
  if (d.failing.length && d.ageHours >= 2) return true;
  if (d.ageDays < 1) return false;
  return d.failing.length > 0 || ["dirty", "blocked", "behind", "unstable"].includes(d.state) || d.major;
}

// Red fixes of a default branch first, then contributor PRs that can merge now, then the others; the oldest first within each.
export function rank(list) {
  const order = (d) => (urgent(d) ? 0 : d.kind === "contributor" && d.state === "clean" && !d.failing.length ? 1 : 2);
  return [...list].sort((a, b) => order(a) - order(b) || b.ageDays - a.ageDays || a.number - b.number);
}

export function reportMarkdown(repos, now) {
  const day = (t) => t.slice(0, 16).replace("T", " ");
  const all = repos.flatMap((r) => r.prs);
  const by = (k) => all.filter((p) => p.kind === k).length;
  return [
    `# Open pull requests (${day(now)} UTC)`,
    "",
    `${all.length} pull requests need an agent: ${by("contributor")} from contributors, ${by("dependabot")} Dependabot, ${by("gel")} GEL, ${by("own")} ours.`,
    "",
    "| Repository | Need an agent | Contributors | Bots | Ours |",
    "|---|---|---|---|---|",
    ...[...repos].sort((a, b) => b.prs.length - a.prs.length).map((r) => `| ${r.repo} | ${r.prs.length} | ${r.prs.filter((p) => p.kind === "contributor").length} | ${r.prs.filter((p) => p.kind === "dependabot" || p.kind === "gel").length} | ${r.prs.filter((p) => p.kind === "own").length} |`),
    "",
  ].join("\n");
}
