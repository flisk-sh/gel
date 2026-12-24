import { test } from "node:test";
import assert from "node:assert/strict";
import { verdict, retryDue, RETRY, SINCE } from "../lib/merge-green.mjs";

const now = Date.parse(SINCE) + 24 * 60 * 60_000;
const run = (over) => ({ id: 1, name: "gel / GEL guards", status: "completed", conclusion: "failure", ...over });
const pr = (commits = []) => ({ createdAt: SINCE, headRefOid: "abc", pushes: [{ activity_type: "branch_creation", after: "abc", actor: { login: "odykyi" } }], headRefName: "claude/x", baseRefName: "main", mergeable: "MERGEABLE", commits });
const notStarted = { 1: ["The job was not started because recent account payments have failed or your spending limit needs to be increased."] };

test("checks GitHub never started are started again", () => {
  const v = verdict({ pr: pr(), repo: "r", base: "main", runs: [run()], now });
  assert.equal(v.verdict, "skip");
  assert.equal(retryDue({ pr: pr(), failed: v.failedRuns, notes: notStarted, now }), true);
});

test("a real failure is left alone, also beside one that never started", () => {
  assert.equal(retryDue({ pr: pr(), failed: [run()], notes: { 1: ["expected 1 to equal 2"] }, now }), false);
  assert.equal(retryDue({ pr: pr(), failed: [run(), run({ id: 2 })], notes: notStarted, now }), false);
  assert.equal(retryDue({ pr: pr(), failed: [], notes: {}, now }), false);
});

test("a failed commit status rules the retry out", () => {
  const v = verdict({ pr: pr(), repo: "r", base: "main", runs: [run()], statuses: [{ state: "failure", context: "sonar" }], now });
  assert.equal(v.failedRuns, undefined);
});

test("at most one retry every six hours", () => {
  const at = (h) => [{ messageHeadline: RETRY, committedDate: new Date(now - h * 60 * 60_000).toISOString() }];
  assert.equal(retryDue({ pr: pr(at(1)), failed: [run()], notes: notStarted, now }), false);
  assert.equal(retryDue({ pr: pr(at(7)), failed: [run()], notes: notStarted, now }), true);
});

test("a job GitHub had no machine for is started again, at most every six hours", () => {
  const notes = { 1: ["The job was not acquired by Runner of type hosted even after multiple attempts", "Due to capacity constraints, jobs targeting macOS arm64 runners may experience longer queue times."] };
  const v = verdict({ pr: pr(), repo: "r", base: "main", runs: [run({ name: "Mac app compiles", conclusion: "cancelled" })], now });
  assert.equal(retryDue({ pr: pr(), failed: v.failedRuns, notes, now }), true);
  const at = (h) => [{ messageHeadline: RETRY, committedDate: new Date(now - h * 60 * 60_000).toISOString() }];
  assert.equal(retryDue({ pr: pr(at(1)), failed: v.failedRuns, notes, now }), false);
  assert.equal(retryDue({ pr: pr(at(7)), failed: v.failedRuns, notes, now }), true);
});
