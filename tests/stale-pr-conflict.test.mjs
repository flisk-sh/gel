// A loop PR that conflicts with the default branch is rebuilt like a red one (flisk-sh/flisk-inference#209 sat DIRTY: the
// conflict job leaves workflow files alone and the loop called it "already open").
import test from "node:test";
import assert from "node:assert/strict";
import { isRebuildable, isConflicting, LOOP_AUTHOR } from "../lib/stale-pr.mjs";

const loop = [{ authors: [{ name: LOOP_AUTHOR }] }];
const green = [{ conclusion: "SUCCESS" }];

test("a conflicting loop PR is rebuilt", () => {
  assert.equal(isRebuildable({ statusCheckRollup: green, commits: loop, mergeable: "CONFLICTING", mergeStateStatus: "DIRTY" }), true);
  assert.equal(isRebuildable({ statusCheckRollup: green, commits: loop, mergeStateStatus: "DIRTY" }), true);
});

test("a clean green loop PR is left alone", () => {
  assert.equal(isRebuildable({ statusCheckRollup: green, commits: loop, mergeable: "MERGEABLE", mergeStateStatus: "CLEAN" }), false);
  assert.equal(isConflicting(null), false);
});

test("a conflicting PR with a person's commit is never rebuilt over it", () => {
  const mixed = [...loop, { authors: [{ name: "Someone" }] }];
  assert.equal(isRebuildable({ statusCheckRollup: green, commits: mixed, mergeable: "CONFLICTING" }), false);
});

test("the co-author trailer of the flisk-gel account does not make a loop PR look like a person's", () => {
  const withCredit = [{ authors: [{ name: LOOP_AUTHOR }, { name: "flisk-gel" }] }];
  assert.equal(isRebuildable({ statusCheckRollup: green, commits: withCredit, mergeable: "CONFLICTING" }), true);
  assert.equal(isRebuildable({ statusCheckRollup: [{ conclusion: "FAILURE" }], commits: withCredit }), true);
  assert.equal(isRebuildable({ statusCheckRollup: green, commits: [{ authors: [{ name: LOOP_AUTHOR }, { name: "odykyi" }] }], mergeable: "CONFLICTING" }), false);
});
