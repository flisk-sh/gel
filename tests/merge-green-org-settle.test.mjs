import assert from "node:assert/strict";
import { test } from "node:test";
import { verdict } from "../lib/merge-green.mjs";

// flisk-sh/pages#375 (gel/bump-pin) was green but waited 10 minutes: only agent pull requests settle.
const now = Date.parse("2027-01-02T12:00:00Z");
const fresh = "2027-01-02T11:55:00Z";
const pr = (headRefName) => ({
  headRefOid: "abc", pushes: [{ activity_type: "branch_creation", after: "abc", actor: { login: "flisk-gel[bot]" } }],
  createdAt: fresh, isDraft: false, labels: [], isCrossRepository: false, headRefName, baseRefName: "main",
  reviewDecision: "", mergeable: "MERGEABLE", commits: [{ committedDate: fresh }],
});
const ask = (headRefName) => verdict({ pr: pr(headRefName), repo: "pages", base: "main", runs: [{ name: "test", conclusion: "success", status: "completed", started_at: fresh }], now });

test("a green org pull request merges at once", () => {
  assert.equal(ask("gel/bump-pin").verdict, "merge");
});

test("a green agent pull request still waits 10 minutes after its last push", () => {
  assert.equal(ask("claude/x").verdict, "wait");
});
