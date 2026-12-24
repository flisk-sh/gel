import { test } from "node:test";
import assert from "node:assert/strict";
import { verdict, backlogStep, BACKLOG, BACKLOG_PER_HOUR, SINCE } from "../lib/merge-green.mjs";

const now = Date.parse(SINCE) + 24 * 60 * 60_000;
const pr = (over) => ({ url: BACKLOG[0], createdAt: "2026-11-29T00:00:00Z", headRefOid: "abc", pushes: [{ activity_type: "branch_creation", after: "abc", actor: { login: "odykyi" } }], headRefName: "claude/x", baseRefName: "main", mergeable: "MERGEABLE", ...over });
const green = [{ name: "test", status: "completed", conclusion: "success" }];
const judge = (p, runs = green) => verdict({ pr: p, repo: "r", base: "main", runs, now }).verdict;

const whole = (p) => verdict({ pr: p, repo: "r", base: "main", runs: green, now });
const other = "https://github.com/flisk-sh/code/pull/205";

test("a named old pull request merges at once; other old ones are marked as backlog", () => {
  assert.deepEqual([whole(pr()).verdict, whole(pr()).backlog], ["merge", undefined]);
  assert.deepEqual([whole(pr({ url: other })).verdict, whole(pr({ url: other })).backlog], ["merge", true]);
  assert.equal(judge(pr({ url: other }), [{ ...green[0], conclusion: "failure" }]), "skip");
});

test("the backlog goes a few an hour, one per repository, up to date, and stops on a red default branch", () => {
  const step = (over) => backlogStep({ used: 0, repoTaken: false, red: [], behind: 0, ...over }).verdict;
  assert.equal(step({}), "merge");
  assert.equal(step({ behind: 4 }), "update");
  assert.equal(step({ used: BACKLOG_PER_HOUR }), "hold");
  assert.equal(step({ repoTaken: true }), "hold");
  assert.equal(step({ red: ["test"] }), "hold");
});

test("the other rules still hold for it", () => {
  assert.equal(judge(pr({ isDraft: true })), "skip");
  assert.equal(judge(pr(), [{ ...green[0], conclusion: "failure" }]), "skip");
});
