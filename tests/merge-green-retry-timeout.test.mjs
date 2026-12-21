import { test } from "node:test";
import assert from "node:assert/strict";
import { retryDue, RETRY, SINCE } from "../lib/merge-green.mjs";

// flisk-sh/scoop-bucket#27: GEL guards hit the 10-minute limit and stayed cancelled for two days.
const now = Date.parse(SINCE) + 24 * 60 * 60_000;
const run = (id = 1) => ({ id, name: "gel / GEL guards", status: "completed", conclusion: "cancelled" });
const pr = (commits = []) => ({ createdAt: SINCE, headRefName: "gel/bump-pin", baseRefName: "main", mergeable: "MERGEABLE", commits });
const timedOut = { 1: ["The job has exceeded the maximum execution time of 10m0s", "The operation was canceled."] };
const retried = (hoursAgo) => [{ messageHeadline: RETRY, committedDate: new Date(now - hoursAgo * 60 * 60_000).toISOString() }];

test("a check that timed out is started again", () => {
  assert.equal(retryDue({ pr: pr(), failed: [run()], notes: timedOut, now }), true);
});

test("a timeout is retried once per head commit, however long ago", () => {
  assert.equal(retryDue({ pr: pr(retried(1)), failed: [run()], notes: timedOut, now }), false);
  assert.equal(retryDue({ pr: pr(retried(48)), failed: [run()], notes: timedOut, now }), false);
});

test("a timeout beside a real failure is left alone", () => {
  assert.equal(retryDue({ pr: pr(), failed: [run(), run(2)], notes: { ...timedOut, 2: ["expected 1 to equal 2"] }, now }), false);
});

test("a job GitHub never started still waits six hours between retries", () => {
  const notStarted = { 1: ["The job was not started because your spending limit needs to be increased."] };
  assert.equal(retryDue({ pr: pr(retried(1)), failed: [run()], notes: notStarted, now }), false);
  assert.equal(retryDue({ pr: pr(retried(7)), failed: [run()], notes: notStarted, now }), true);
});
