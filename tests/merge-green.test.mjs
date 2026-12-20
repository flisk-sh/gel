import assert from "node:assert/strict";
import { test } from "node:test";
import { verdict } from "../lib/merge-green.mjs";

const now = Date.parse("2027-01-02T12:00:00Z");
const pr = {
  createdAt: "2027-01-01T00:00:00Z", isDraft: false, labels: [], isCrossRepository: false, headRefName: "claude/x-abc123",
  baseRefName: "main", reviewDecision: "", mergeable: "MERGEABLE", commits: [{ committedDate: "2027-01-01T00:00:00Z" }],
};
const run = (name, conclusion, status = "completed", started_at = "2027-01-01T01:00:00Z") => ({ name, conclusion, status, started_at });
const ask = (over = {}) => verdict({ pr, repo: "chat", base: "main", runs: [run("test", "success")], now, ...over });

test("a green agent pull request merges", () => {
  assert.equal(ask().verdict, "merge");
  assert.equal(ask({ runs: [run("test", "success"), run("docs", "skipped")], statuses: [{ context: "Sonar", state: "success" }] }).verdict, "merge");
});

test("nothing merges while a check runs, or before one passed", () => {
  assert.equal(ask({ runs: [run("test", "success"), run("gel / GEL guards", null, "in_progress")] }).verdict, "wait");
  assert.equal(ask({ statuses: [{ context: "Sonar", state: "pending" }] }).verdict, "wait");
  assert.equal(ask({ runs: [] }).verdict, "wait");
  assert.equal(ask({ runs: [run("label", "skipped")] }).verdict, "wait");
  assert.equal(ask({ pr: { ...pr, commits: [{ committedDate: "2027-01-02T11:55:00Z" }] } }).verdict, "wait");
  assert.equal(ask({ pr: { ...pr, mergeable: "UNKNOWN" } }).verdict, "wait");
});

test("a red or cancelled check blocks, unless a newer run of it passed", () => {
  for (const bad of ["failure", "cancelled", "timed_out", "action_required"]) assert.equal(ask({ runs: [run("test", bad)] }).verdict, "skip", bad);
  assert.equal(ask({ statuses: [{ context: "Sonar", state: "failure" }] }).verdict, "skip");
  assert.equal(ask({ runs: [run("test", "cancelled"), run("test", "success", "completed", "2027-01-01T02:00:00Z")] }).verdict, "merge");
  assert.equal(ask({ runs: [run("test", "success"), run("test", "failure", "completed", "2027-01-01T02:00:00Z")] }).verdict, "skip");
});

test("key-holding repositories, drafts, holds, forks, other branches, old and disputed pull requests stay", () => {
  for (const repo of ["secrets", "gel", ".github"]) assert.equal(ask({ repo }).verdict, "skip", repo);
  for (const over of [
    { isDraft: true }, { labels: [{ name: "hold" }] }, { isCrossRepository: true }, { headRefName: "dependabot/npm/x" },
    { baseRefName: "claude/other" }, { reviewDecision: "CHANGES_REQUESTED" }, { mergeable: "CONFLICTING" }, { createdAt: "2026-12-19T00:00:00Z" },
  ]) assert.equal(ask({ pr: { ...pr, ...over } }).verdict, "skip", JSON.stringify(over));
});

test("gel merges only a guard branch that touches guard files", () => {
  const files = (...paths) => ({ ...pr, headRefName: "claude/gel-guard-x", files: paths.map((path) => ({ path })), changedFiles: paths.length });
  const gel = (p) => ask({ repo: "gel", pr: p }).verdict;
  assert.equal(gel(files("guards/a/index.mjs", "lib/guards.mjs", "scores.json", "tests/a.test.mjs", "site/public/index.html")), "merge");
  for (const path of ["lib/merge-green.mjs", "lib/config.mjs", "scripts/x.mjs", ".github/workflows/ci.yml", "action.yml", "package.json", "tests/merge-green.test.mjs"]) {
    assert.equal(gel(files("guards/a/index.mjs", path)), "skip", path);
  }
  assert.equal(gel({ ...files("guards/a/index.mjs"), headRefName: "claude/other" }), "skip");
  assert.equal(gel({ ...files("guards/a/index.mjs"), changedFiles: 101 }), "skip");
  assert.equal(gel(files()), "skip");
  for (const repo of ["secrets", ".github"]) assert.equal(ask({ repo, pr: files("guards/a/index.mjs") }).verdict, "skip", repo);
});
