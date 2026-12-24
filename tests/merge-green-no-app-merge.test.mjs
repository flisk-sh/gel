import assert from "node:assert/strict";
import { test } from "node:test";
import { verdict } from "../lib/merge-green.mjs";

// flisk-sh/ship#63 (gel/bump-pin) was green but every merge was refused: ship's ruleset lets only a person merge into main.
const now = Date.parse("2027-01-02T12:00:00Z");
const old = "2027-01-01T00:00:00Z";
const pr = (headRefName) => ({
  headRefOid: "abc", pushes: [{ activity_type: "branch_creation", after: "abc", actor: { login: "flisk-gel[bot]" } }],
  createdAt: old, isDraft: false, labels: [], isCrossRepository: false, headRefName, baseRefName: "main",
  reviewDecision: "", mergeable: "MERGEABLE", commits: [{ committedDate: old }],
});
const ask = (repo, headRefName) => verdict({ pr: pr(headRefName), repo, base: "main", runs: [{ name: "test", conclusion: "success", status: "completed", started_at: old }], now });

test("ship is left to a person, org-job and agent pull requests alike", () => {
  assert.equal(ask("ship", "gel/bump-pin").verdict, "skip");
  assert.equal(ask("ship", "claude/x").verdict, "skip");
});

test("other repositories still merge when green", () => {
  assert.equal(ask("pages", "gel/bump-pin").verdict, "merge");
  assert.equal(ask("pages", "claude/x").verdict, "merge");
});
