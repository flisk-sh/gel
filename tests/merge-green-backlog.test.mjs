import { test } from "node:test";
import assert from "node:assert/strict";
import { verdict, BACKLOG, SINCE } from "../lib/merge-green.mjs";

const now = Date.parse(SINCE) + 24 * 60 * 60_000;
const pr = (over) => ({ url: BACKLOG[0], createdAt: "2026-11-29T00:00:00Z", headRefName: "claude/x", baseRefName: "main", mergeable: "MERGEABLE", ...over });
const green = [{ name: "test", status: "completed", conclusion: "success" }];
const judge = (p, runs = green) => verdict({ pr: p, repo: "r", base: "main", runs, now }).verdict;

test("an approved old pull request merges when green; other old ones stay", () => {
  assert.equal(judge(pr()), "merge");
  assert.equal(judge(pr({ url: "https://github.com/flisk-sh/code/pull/205" })), "skip");
});

test("the other rules still hold for it", () => {
  assert.equal(judge(pr({ isDraft: true })), "skip");
  assert.equal(judge(pr(), [{ ...green[0], conclusion: "failure" }]), "skip");
});
