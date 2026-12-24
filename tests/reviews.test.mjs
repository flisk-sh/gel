// flisk-sh/gel#585: a member with read access requested changes, reviewDecision stayed empty, and GEL merged.
import { test } from "node:test";
import assert from "node:assert/strict";
import { changesRequested, objectors } from "../lib/reviews.mjs";
import { verdict } from "../lib/merge-green.mjs";
import { canMergeGreen } from "../lib/bump-pin.mjs";
import { isRejected } from "../lib/stale-pr.mjs";

const review = (login, state, authorAssociation = "MEMBER") => ({ author: { login }, authorAssociation, state });
const pr = (reviews) => ({ reviewDecision: "", reviews });

test("a team member's request for changes counts although reviewDecision is empty", () => {
  const no = pr([review("reader", "CHANGES_REQUESTED"), review("reader", "COMMENTED")]);
  assert.deepEqual(objectors(no), ["reader"]);
  assert.equal(verdict({ pr: { ...no, headRefOid: "abc", pushes: [{ activity_type: "branch_creation", after: "abc", actor: { login: "odykyi" } }], headRefName: "claude/x", baseRefName: "main", createdAt: "2026-12-24T00:00:00Z" }, repo: "gel", base: "main" }).why, "changes requested");
  assert.equal(canMergeGreen([{ name: "t", status: "completed", conclusion: "success" }], "CLEAN", no), false);
  assert.equal(isRejected({ ...no, commits: [{ authors: [{ name: "GEL autofix" }] }] }), true);
});

test("an approval or a dismissal takes it back, and a stranger's review holds nothing", () => {
  assert.equal(changesRequested(pr([review("reader", "CHANGES_REQUESTED"), review("reader", "APPROVED")])), false);
  assert.equal(changesRequested(pr([review("reader", "DISMISSED")])), false);
  assert.equal(changesRequested(pr([review("stranger", "CHANGES_REQUESTED", "NONE")])), false);
  assert.equal(changesRequested({ reviewDecision: "CHANGES_REQUESTED" }), true);
});
