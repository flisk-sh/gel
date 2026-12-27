// Pure rules of the code-alerts job (scripts/alert-fix.mjs, ADR 0021): which open alerts get a fix from GitHub's autofix, what a
// generated change may touch, and when its pull request may merge by itself.
import { GEL_PUSHERS, pushedOnlyBy, UNPROVEN } from "./merge-green.mjs";
import { changesRequested } from "./reviews.mjs";
import { SHARED } from "../house/flisk/shared-files/manifest.mjs";
import { isTestPath } from "./fs.mjs";

export const SEVERITIES = ["critical", "high", "medium", "low", "error", "warning", "note"];
export const severity = (a) => a.rule.security_severity_level || a.rule.severity || "note";
const rank = (a) => { const i = SEVERITIES.indexOf(severity(a)); return i < 0 ? SEVERITIES.length : i; };
const pathOf = (a) => a.most_recent_instance?.location?.path ?? "";

// The fix is local to the flagged expression: what the program does with ordinary input stays the same. Any other rule may need
// a new limit, allowlist or status code, so its pull request is a draft.
export const SAFE_RULES = new Set([
  "js/double-escaping", "js/bad-tag-filter", "js/incomplete-sanitization", "js/incomplete-multi-character-sanitization",
  "js/insecure-randomness", "actions/missing-workflow-permissions",
]);
// A local fix sits on a gel/fix-* branch like GEL's other rewrites, so tests-with-change does not ask for a test: the repository's
// own tests judge it. A draft does not: its change is new behaviour, and the guard asks for a test before it can merge.
export const branchFor = (rule) => `${SAFE_RULES.has(rule) ? "gel/fix-alert-" : "gel/alert-"}${rule.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
export const isAlertBranch = (b) => /^gel\/(?:fix-)?alert-/.test(b);

/** Open CodeQL alerts GitHub can write a fix for, in our own code: no test, no fork, no archived repository. */
/** The shared file (templates/shared) an alert's file is a site's copy of, or null. A fix goes in GEL's one source, never in the copy. */
const nameOf = (path) => path.slice(path.lastIndexOf("/") + 1);
export const sharedSource = (a) => (a.repository.full_name === "flisk-sh/gel" ? null : Object.keys(SHARED).find((f) => nameOf(f) === nameOf(pathOf(a))) ?? null);
export function fixable(alerts, { skip = new Set() } = {}) {
  return alerts.filter((a) => a.tool?.name === "CodeQL" && !isTestPath(pathOf(a)) && !/(^|\/)e2e\//.test(pathOf(a)) && !sharedSource(a) && !skip.has(a.repository.full_name));
}

/** One group per repository and rule, most severe first: { repo, rule, branch, safe, alerts: [{ number, path, start, end }] }. */
export function groups(alerts) {
  const byKey = new Map();
  for (const a of [...alerts].sort((x, y) => rank(x) - rank(y))) {
    const key = `${a.repository.full_name} ${a.rule.id}`;
    if (!byKey.has(key)) byKey.set(key, { repo: a.repository.full_name, rule: a.rule.id, branch: branchFor(a.rule.id), safe: SAFE_RULES.has(a.rule.id), alerts: [] });
    byKey.get(key).alerts.push({ number: a.number, path: pathOf(a), start: a.most_recent_instance?.location?.start_line, end: a.most_recent_instance?.location?.end_line });
  }
  return [...byKey.values()];
}

const MANIFEST = /(^|\/)(package(-lock)?\.json|bun\.lockb?|yarn\.lock|pnpm-lock\.yaml|requirements[^/]*\.txt|go\.(mod|sum)|Cargo\.(toml|lock)|Gemfile(\.lock)?)$/;
const MAX_LINES = 80;
/** Why a generated change is refused, or null. files: the compare API's list. rule: a workflow rule may edit its workflow. */
export function refuse(files, group) {
  if (!files.length) return "the change is empty";
  const named = new Set(group.alerts.map((a) => a.path));
  for (const f of files) {
    if (f.status !== "modified") return "it adds, removes or renames a file";
    if (MANIFEST.test(f.filename)) return "it changes a dependency";
    if (isTestPath(f.filename)) return "it changes a test";
    if (f.filename.startsWith(".github/") && !group.rule.startsWith("actions/")) return "it changes a workflow";
    if (!named.has(f.filename)) return "it changes a file no alert names";
  }
  return files.reduce((n, f) => n + f.additions + f.deletions, 0) > MAX_LINES ? `it changes more than ${MAX_LINES} lines` : null;
}

/** Does the change edit the lines each alert names? CodeQL reports only on changed lines of a pull request, so silence proves nothing elsewhere. */
export function editsFlagged(files, group) {
  const touched = new Map(files.map((f) => {
    const lines = new Set();
    let at = 0, replacing = false; // a "+" right after a "-" replaces that line, one on its own is an insert
    for (const l of (f.patch ?? "").split("\n")) {
      const hunk = /^@@ -(\d+)/.exec(l);
      if (l.startsWith("+")) { if (!replacing) lines.add(at); continue; }
      replacing = l.startsWith("-");
      if (hunk) at = Number(hunk[1]);
      else if (replacing) lines.add(at++);
      else at++;
    }
    return [f.filename, lines];
  }));
  return group.alerts.every((a) => [...(touched.get(a.path) ?? [])].some((n) => n >= a.start && n <= (a.end ?? a.start)));
}

/** Did CodeQL scan this pull request as it is now (`shas`: its head and merge commit) and find no alert of the group's rule? */
export const scannedClean = (group, { analyses, open, shas }) =>
  analyses.some((x) => x.tool?.name === "CodeQL" && !x.error && shas.includes(x.commit_sha)) && !open.some((a) => a.rule.id === group.rule);

/** What a refused API call means: "wait" (GitHub takes about ten autofix requests a minute), "permission", or "other". */
export function refusal(stderr) {
  const s = String(stderr ?? "");
  if (/rate limit|abuse detection|HTTP 429/i.test(s)) return "wait";
  return /Resource not accessible/i.test(s) ? "permission" : "other";
}

const PASSED = ["SUCCESS", "SKIPPED", "NEUTRAL"];
const TESTS = /test|build|smoke|typecheck|\bci\b/i;
/** Why a pull request of a safe rule waits, or null when it may merge. pr.pushes: GitHub's push record of its branch. fixed: scannedClean() of it. */
export function holdMerge(pr, { fixed, running }) {
  const checks = pr.statusCheckRollup ?? [];
  const result = (c) => c.conclusion || c.state;
  if (pr.isDraft) return "a draft";
  if (!pushedOnlyBy(pr, GEL_PUSHERS)) return UNPROVEN;
  if (changesRequested(pr)) return "changes requested";
  if (running || checks.some((c) => !result(c) || result(c) === "PENDING")) return "checks running";
  if (!checks.every((c) => PASSED.includes(result(c)))) return "a check failed";
  if (!checks.some((c) => result(c) === "SUCCESS" && TESTS.test(`${c.workflowName ?? ""} ${c.name ?? c.context}`))) return "no test or build ran on it";
  if (!fixed) return "the scanner has not confirmed the fix";
  return pr.mergeStateStatus === "CLEAN" ? null : "GitHub does not allow the merge yet";
}

const OURS = "fix(security): change the code behind code-scanning alert";
/** Do the commits read as this job's? Cheap, and not proof: a person who amends one keeps its headline. */
export const looksOurs = (pr) => Boolean(pr.commits?.length) && pr.commits.every((c) => c.messageHeadline.startsWith(OURS));
/**
 * A pull request this job wrote alone whose finished checks failed. On a draft the GEL check does not count: it only asks for a
 * test. pr.pushes: GitHub's record of who pushed (pushedOnlyBy in lib/merge-green.mjs). Closing deletes the branch, so without
 * that proof the pull request stays open.
 */
export function rejectedFix(pr) {
  const checks = pr.statusCheckRollup ?? [], result = (c) => c.conclusion || c.state;
  if (!looksOurs(pr) || !pushedOnlyBy(pr, GEL_PUSHERS)) return false;
  if (checks.some((c) => !result(c) || result(c) === "PENDING")) return false;
  return checks.some((c) => ["FAILURE", "ERROR"].includes(result(c)) && !(pr.isDraft && /GEL guards/.test(c.name ?? c.context)));
}

/** Was a fix for every alert of this group already closed without a merge? Then it is not opened again. closed: PRs of its branch. */
export function turnedDown(group, closed) {
  const seen = new Set(closed.filter((p) => !p.mergedAt && p.title.startsWith(OURS)).flatMap((p) => [...p.title.matchAll(/#(\d+)/g)].map((m) => Number(m[1]))));
  return group.alerts.every((a) => seen.has(a.number));
}

/** The org's open alerts by severity: total, in test files, and how many the autofix can take. Markdown lines. */
export function overview(alerts, covered) {
  const has = new Set(covered);
  const lines = ["| severity | open | in tests | GitHub autofix can take | not covered by it |", "|---|---|---|---|---|"];
  const row = (name, list) => {
    const tests = list.filter((a) => isTestPath(pathOf(a))).length, can = list.filter((a) => has.has(a)).length;
    return `| ${name} | ${list.length} | ${tests} | ${can} | ${list.length - can} |`;
  };
  for (const s of SEVERITIES) { const list = alerts.filter((a) => severity(a) === s); if (list.length) lines.push(row(s, list)); }
  return [...lines, row("**all**", alerts)];
}
