// Pure rules of scripts/pr-findings.mjs (ADR 0029): which scanner alerts on an open pull request a line rewriter may fix, and
// the rewrite itself. The scanner's alert says where; the rewriters are the ones ADR 0002 lets merge unread, and each returns
// null for a line it cannot prove.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { addIgnoreScriptsAll, escapeBackslashFirst, looseEndTag, stripEveryTag, urlWithSlash } from "./fix-codescan.mjs";
import { cutLine, execPathLine, runtimeOf, sortLine, bracketLine } from "./fix-sonar.mjs";
import { isTestPath } from "./fs.mjs";

export const MARK = "[gel-findings]";
const JS = /\.(?:[cm]?[jt]s|[jt]sx)$/;
const WORKFLOW = /^\.github\/(?:workflows|actions)\/.+\.ya?ml$/;
const SHELL = /\.(?:sh|bash)$/;
const langs = (rule) => ["javascript", "typescript"].map((lang) => `${lang}:${rule}`);

// rule id -> the files it may rewrite and the line rewrite
export const REWRITERS = new Map([
  ["js/incomplete-sanitization", { files: JS, rewrite: escapeBackslashFirst }],
  ["js/bad-tag-filter", { files: JS, rewrite: looseEndTag }],
  ["js/incomplete-url-substring-sanitization", { files: JS, rewrite: urlWithSlash }],
  ["js/incomplete-multi-character-sanitization", { files: JS, rewrite: stripEveryTag }],
  ...langs("S2871").map((id) => [id, { files: JS, rewrite: sortLine }]),
  ...langs("S5852").map((id) => [id, { files: JS, rewrite: cutLine }]),
  ...langs("S4036").map((id) => [id, { files: JS, rewrite: (line, ctx) => execPathLine(line, ctx.runtime()) }]),
  ["shell:S7688", { files: SHELL, rewrite: bracketLine }],
  ["githubactions:S6505", { files: WORKFLOW, rewrite: addIgnoreScriptsAll }],
]);

// sign-in, sessions, secrets and what runs production are a person's or an agent's work, never a rewrite that merges unread
const SENSITIVE = /auth|session|log-?in|sign-?in|token|secret|credential|password|passwd/i;
const WORKER_CONFIG = /(^|\/)wrangler\.(?:toml|jsonc?)$/;
const DEPLOY = /^\.github\/.*(?:deploy|release|publish|rotate)/i;

/** Why GEL leaves a file alone, or null. */
export function leftAlone(file) {
  if (isTestPath(file) || /(^|\/)(?:tests?|__tests__|e2e|fixtures?)\//.test(file)) return "a test file";
  if (SENSITIVE.test(file)) return "its path names sign-in or secrets";
  if (WORKER_CONFIG.test(file) || DEPLOY.test(file)) return "it configures production";
  return null;
}

/** The line numbers (in the head file) a unified diff patch adds. */
export function addedLines(patch = "") {
  const out = new Set();
  let at = 0;
  for (const l of patch.split("\n")) {
    const hunk = /^@@ -\d+(?:,\d+)? \+(\d+)/.exec(l);
    if (hunk) at = Number(hunk[1]);
    else if (l.startsWith("+")) out.add(at++);
    else if (!l.startsWith("-") && !l.startsWith("\\")) at++;
  }
  return out;
}

/**
 * alerts: open code-scanning alerts of refs/pull/N/merge. changed: the pulls/N/files list.
 * Returns { todo: [{ number, rule, file, line, sha }], left: [{ number, rule, why }] }. Only lines the pull request adds.
 */
export function plan(alerts, changed) {
  const added = new Map(changed.map((f) => [f.filename, addedLines(f.patch)]));
  const todo = [], left = [];
  for (const a of alerts) {
    const { commit_sha: sha, location: { path: file, start_line: line } = {} } = a.most_recent_instance ?? {};
    const rule = a.rule.id;
    if (!added.get(file)?.has(line)) continue; // not this pull request's line: the nightly loop and Code alerts own it
    const rw = REWRITERS.get(rule);
    const why = leftAlone(file) ?? (!rw ? "no rule rewrites it" : !rw.files.test(file) ? "no rule rewrites this kind of file" : null);
    if (why) left.push({ number: a.number, rule, why });
    else todo.push({ number: a.number, rule, file, line, sha });
  }
  return { todo, left };
}

/**
 * Rewrite the planned lines under `root`. scanned(sha, file) is the file as the scanner read it: a line that differs there
 * from the branch is not the alert's line any more. Returns { files, fixed: [numbers], left }.
 */
export function rewrite(root, todo, scanned) {
  const files = new Set(), fixed = [], left = [];
  const byFile = new Map();
  for (const t of todo) byFile.set(t.file, [...(byFile.get(t.file) ?? []), t]);
  for (const [file, list] of byFile) {
    const lines = readFileSync(join(root, file), "utf8").split("\n");
    let runtime;
    const ctx = { runtime: () => (runtime === undefined ? (runtime = runtimeOf(root, file)) : runtime) };
    const done = new Set(); // two alerts on one line: the rewrite counts for both
    for (const t of list) {
      const i = t.line - 1;
      if (done.has(i)) { fixed.push(t.number); continue; }
      const seen = scanned(t.sha, file)?.split("\n")[i];
      const next = seen !== undefined && seen === lines[i] ? REWRITERS.get(t.rule).rewrite(lines[i], ctx) : null;
      if (next == null || next === lines[i]) { left.push({ number: t.number, rule: t.rule, why: seen === lines[i] ? "the rule cannot prove a rewrite of this line" : "the line moved since the scan" }); continue; }
      // a `bun x` rewrite under a node shebang would run under node
      if (t.rule.endsWith(":S4036") && ctx.runtime() === "bun" && /^#!.*\bnode\b/.test(lines[0])) lines[0] = "#!/usr/bin/env bun";
      lines[i] = next;
      done.add(i);
      fixed.push(t.number);
    }
    if (done.size) { writeFileSync(join(root, file), lines.join("\n")); files.add(file); }
  }
  return { files: [...files], fixed, left };
}

/** Which open pull requests this job may touch: our agent branches, from the same repository, not held. */
export const mine = (pr) =>
  !pr.draft && /^claude\//.test(pr.head?.ref ?? "") && pr.head?.repo?.full_name === pr.base?.repo?.full_name && !(pr.labels ?? []).some((l) => l.name === "hold");

export const message = (numbers) => `fix(gel): rewrite the lines of code-scanning alert ${numbers.map((n) => `#${n}`).join(", ")} ${MARK}

Pushed by GEL (flisk-sh/gel scripts/pr-findings.mjs, ADR 0029): only lines this pull request adds, at the place the scanner
named. Revert the commit to undo it.`;

/** The head commit's check runs that failed, by name. */
export const failed = (runs) => runs.filter((r) => r.conclusion === "failure").map((r) => r.name);
export const guardsFailed = (runs) => failed(runs).some((n) => /(^|\/ )GEL guards$/.test(n));

export const RESCAN = "[gel-rescan]";
/**
 * The `SonarCloud` check is computed once, when the alerts are uploaded. It can count issues SonarCloud closed seconds later
 * (flisk-sh/learn#166). Behind means: it failed, the quality gate passed, and no SonarCloud alert is open on the pull request.
 * runs: the head commit's check runs as { name, conclusion, app, completed_at }.
 */
export function behind(runs, openSonarAlerts, now) {
  const check = runs.find((r) => r.name === "SonarCloud" && r.app === "github-advanced-security");
  const gate = runs.find((r) => r.name === "SonarCloud Code Analysis" && r.app === "sonarqubecloud");
  if (check?.conclusion !== "failure" || gate?.conclusion !== "success" || openSonarAlerts !== 0) return false;
  return now - Date.parse(check.completed_at) > 10 * 60_000; // the alerts of a fresh commit may still be arriving
}
