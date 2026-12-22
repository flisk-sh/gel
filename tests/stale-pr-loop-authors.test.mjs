// The loop's commits name two authors (GEL autofix and the flisk-gel co-author); that must still read as "only the loop's own".
import test from "node:test";
import assert from "node:assert/strict";
import { isRebuildable, LOOP_AUTHOR } from "../lib/stale-pr.mjs";

const green = [{ conclusion: "SUCCESS" }];

test("the co-author trailer of the flisk-gel account does not make a loop PR look like a person's", () => {
  const withCredit = [{ authors: [{ name: LOOP_AUTHOR }, { name: "flisk-gel" }] }];
  assert.equal(isRebuildable({ statusCheckRollup: green, commits: withCredit, mergeable: "CONFLICTING" }), true);
  assert.equal(isRebuildable({ statusCheckRollup: [{ conclusion: "FAILURE" }], commits: withCredit }), true);
  assert.equal(isRebuildable({ statusCheckRollup: green, commits: [{ authors: [{ name: LOOP_AUTHOR }, { name: "odykyi" }] }], mergeable: "CONFLICTING" }), false);
});
