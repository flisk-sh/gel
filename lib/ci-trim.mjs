// Two CI cuts every repo gets from one fleet PR (ADR 0015, points 2 and 5). Pure text in, text out: scripts/ci-trim.mjs reads
// and writes the files.
import { parseYaml } from "./yaml-lite.mjs";
// 1. A workflow that calls the shared tests, CodeQL or dependency review from flisk-sh/.github skips a pull request whose
//    files are only GEL's own (`paths-ignore`). A pin bump then starts the required `gel / GEL guards` check and nothing else.
// 2. A workflow that runs on pull_request gets a concurrency group per PR with cancel-in-progress, so a new push stops the
//    run for the commit before it. Runs on other events get a group of their own and are never cancelled.

/** Files that GEL's fleet jobs write and that no test, CodeQL scan or dependency review can say anything about. */
export const GEL_ONLY = [".github/workflows/gel*.yml", ".github/workflows/endowment.yml", "docs/gel.json"];
export const SHARED = /uses:\s*flisk-sh\/\.github\/\.github\/workflows\/(ci|codeql|dependency-review)\.yml@/;
// The workflow that holds the GEL guards must always run: the required check comes from it.
export const GEL_GUARDS = /uses:\s*flisk-sh\/gel\/\.github\/workflows\/gel\.yml@/;
// Activity types where one run must not stop another: a label, a close or an edit is a different job, not a newer commit.
const KEEP_TYPES = /\b(labeled|unlabeled|closed|edited|assigned|unassigned|review_requested|review_request_removed|auto_merge_enabled|auto_merge_disabled|milestoned|demilestoned)\b/;
const IGNORE_COMMENT = "# a PR that only moves GEL's files runs the GEL guards and nothing here (flisk-sh/gel ADR 0015)";
export const CONCURRENCY = [
  "# a new push to a PR stops the run for the commit before it; other events never share a group (flisk-sh/gel ADR 0015)",
  "concurrency:",
  "  group: ${{ github.workflow }}-${{ github.event_name }}-${{ github.event.pull_request.number || github.run_id }}",
  "  cancel-in-progress: true",
];

/**
 * The workflow with a one-line `on:` (`on: [push, pull_request]` or `on: pull_request`) written as a block, so the other
 * rewrites can add to it, or null when it has no such line. Only plain event names are expanded: `on: { … }` stays.
 */
export function expandInlineOn(text) {
  const lines = text.split("\n");
  const at = lines.findIndex((l) => /^(on|"on"|'on'):\s*\S/.test(l) && !/^(on|"on"|'on'):\s*#/.test(l));
  if (at < 0) return null;
  const m = lines[at].match(/^(?:on|"on"|'on'):\s*(\[([^\]]*)\]|([A-Za-z_]+))\s*(#.*)?$/);
  if (!m) return null;
  const events = (m[2] ?? m[3]).split(",").map((e) => e.trim().replace(/^["']|["']$/g, "")).filter(Boolean);
  if (!events.length || events.some((e) => !/^[a-z_]+$/.test(e))) return null;
  lines.splice(at, 1, `on:${m[4] ? ` ${m[4]}` : ""}`, ...events.map((e) => `  ${e}:`));
  return lines.join("\n");
}

// Lines of the top-level `on:` block: [start, end) with end before trailing blank and comment lines.
function onBlock(lines) {
  const start = lines.findIndex((l) => /^(on|"on"|'on'):\s*(#.*)?$/.test(l));
  if (start < 0) return null;
  let end = start + 1;
  while (end < lines.length && (lines[end].trim() === "" || /^\s/.test(lines[end]) || lines[end].startsWith("#"))) end++;
  while (end > start + 1 && (lines[end - 1].trim() === "" || lines[end - 1].trim().startsWith("#"))) end--;
  return { start, end };
}
const indentOf = (l) => l.length - l.trimStart().length;
const uncommented = (l) => l.replace(/\s+#.*$/, "");

/** The `pull_request:` trigger inside on: as { at, indent, end, body } (body: its child lines), or null. */
function pullRequest(lines, block) {
  const at = lines.findIndex((l, i) => i > block.start && i < block.end && /^\s+pull_request:/.test(l));
  if (at < 0) return null;
  const indent = indentOf(lines[at]);
  let end = at + 1;
  while (end < block.end && (lines[end].trim() === "" || indentOf(lines[end]) > indent)) end++;
  while (end > at + 1 && lines[end - 1].trim() === "") end--;
  return { at, indent, end, inline: uncommented(lines[at]).trim() !== "pull_request:", body: lines.slice(at + 1, end) };
}

/**
 * Why the GEL-only skip is left out of this workflow, or null. `required`: the default branch's required check names. A
 * required check that one of this workflow's jobs reports (`<job>`, or `<job> / <called job>` for a reusable call) would
 * never report on a skipped run, and the PR could not merge. Code scanning merge protection waits for CodeQL the same way.
 */
export function requiredBlocksSkip(required, text) {
  if (required == null) return "its required checks cannot be read (private repo on the free plan)";
  let jobs = {};
  try { jobs = parseYaml(text).jobs ?? {}; } catch { return "its jobs could not be read, so it is left to a person"; }
  const names = Object.entries(jobs).flatMap(([id, job]) => [id, job?.name].filter((n) => typeof n === "string" && n));
  const ours = required.filter((c) => c.startsWith("code scanning") ? /codeql/i.test(text) : names.some((n) => c === n || c.startsWith(`${n} / `)));
  return ours.length ? `required checks come from it (${ours.join(", ")}) and would never report on a skipped run` : null;
}

/** Why `ensureGelSkip` leaves a workflow alone, or null when it applies. */
export function gelSkipReason(text) {
  if (!SHARED.test(text)) return "calls none of the shared tests, CodeQL or dependency review";
  if (GEL_GUARDS.test(text)) return "also runs the GEL guards, which must run on every PR";
  const lines = text.split("\n");
  const block = onBlock(lines);
  if (!block) return "its on: is not a block, so it is left to a person";
  const pr = pullRequest(lines, block);
  if (!pr) return "does not run on pull_request";
  if (pr.inline && !/^\s+pull_request:\s*(\{\s*\})?\s*(#.*)?$/.test(lines[pr.at])) return "its pull_request: is written inline, so it is left to a person";
  if (pr.body.some((l) => /^\s+paths:/.test(l))) return "already filters on paths:, which cannot be combined with paths-ignore:";
  return null;
}

/** The workflow with the GEL-only files in its pull_request paths-ignore, or null when they are there already. */
export function ensureGelSkip(text) {
  const lines = text.split("\n");
  const block = onBlock(lines);
  const pr = pullRequest(lines, block);
  const child = " ".repeat(pr.indent + 2);
  const ignoreAt = pr.body.findIndex((l) => /^\s+paths-ignore:/.test(l));
  if (ignoreAt >= 0) {
    const at = pr.at + 1 + ignoreAt;
    if (uncommented(lines[at]).trim() !== "paths-ignore:") return null; // a flow list is left as it is
    let end = at + 1;
    while (end < pr.end && (lines[end].trim() === "" || indentOf(lines[end]) > indentOf(lines[at]))) end++;
    const have = lines.slice(at + 1, end).map((l) => l.trim().replace(/^-\s*/, "").replace(/^["']|["']$/g, ""));
    const missing = GEL_ONLY.filter((p) => !have.includes(p));
    if (!missing.length) return null;
    const item = lines.slice(at + 1, end).find((l) => l.trim().startsWith("-"));
    const pad = item ? item.slice(0, indentOf(item)) : `${child}  `;
    lines.splice(end, 0, ...missing.map((p) => `${pad}- "${p}"`));
    return lines.join("\n");
  }
  const add = [`${child}${IGNORE_COMMENT}`, `${child}paths-ignore:`, ...GEL_ONLY.map((p) => `${child}  - "${p}"`)];
  lines[pr.at] = lines[pr.at].replace(/pull_request:\s*(\{\s*\})?/, "pull_request:");
  lines.splice(pr.end, 0, ...add);
  return lines.join("\n");
}

/** Why `ensureConcurrency` leaves a workflow alone, or null when it applies. */
export function concurrencyReason(text) {
  const lines = text.split("\n");
  const block = onBlock(lines);
  if (!block) return /^on:\s*\[?[^\n]*\bpull_request\b(?!_)/m.test(text) ? "its on: is not a block, so it is left to a person" : "does not run on pull_request";
  const pr = pullRequest(lines, block);
  if (!pr) return "does not run on pull_request";
  // A group here would also apply when another workflow calls this one, and could cancel or block its caller.
  if (lines.slice(block.start, block.end).some((l) => /^\s+workflow_call:/.test(l))) return "is also a reusable workflow (workflow_call)";
  if (/^concurrency:/m.test(text) || /^\s+concurrency:/m.test(lines.slice(block.end).join("\n"))) return "has a concurrency group";
  const types = pr.body.find((l) => /^\s+types:/.test(l)) ?? (pr.inline ? lines[pr.at] : "");
  if (KEEP_TYPES.test(uncommented(types))) return "runs on PR activity (labels, close, edits) where one run must not stop another";
  if (!/^jobs:/m.test(text)) return "has no top-level jobs: to put the group before";
  return null;
}

/** The workflow with a per-PR concurrency group before `jobs:`, or null when it has one. Call concurrencyReason first. */
export function ensureConcurrency(text) {
  if (/^concurrency:/m.test(text)) return null;
  const lines = text.split("\n");
  const at = lines.findIndex((l) => /^jobs:/.test(l));
  const before = at > 0 && lines[at - 1].trim() !== "" ? [""] : [];
  lines.splice(at, 0, ...before, ...CONCURRENCY, "");
  return lines.join("\n");
}
