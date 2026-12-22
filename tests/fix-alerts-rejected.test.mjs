import { test } from "node:test";
import assert from "node:assert/strict";
import { rejectedDraft, turnedDown } from "../lib/fix-alerts.mjs";

const title = "fix(security): change the code behind code-scanning alert";
const pr = (more = {}) => ({ isDraft: true, commits: [{ messageHeadline: `${title} #1` }], statusCheckRollup: [{ name: "test", conclusion: "FAILURE" }, { name: "lint", conclusion: "SUCCESS" }], ...more });

test("a draft the repository's own checks reject is closed", () => {
  assert.equal(rejectedDraft(pr()), true);
  assert.equal(rejectedDraft(pr({ statusCheckRollup: [{ context: "ci", state: "ERROR" }] })), true);
});

test("a draft is kept while checks run, when only GEL asks for a test, when ready, and when a person worked on it", () => {
  assert.equal(rejectedDraft(pr({ statusCheckRollup: [{ name: "test", conclusion: "FAILURE" }, { name: "lint", conclusion: "" }] })), false);
  assert.equal(rejectedDraft(pr({ statusCheckRollup: [{ name: "gel / GEL guards", conclusion: "FAILURE" }, { name: "test", conclusion: "SUCCESS" }] })), false);
  assert.equal(rejectedDraft(pr({ isDraft: false })), false);
  assert.equal(rejectedDraft(pr({ commits: [{ messageHeadline: `${title} #1` }, { messageHeadline: "keep spaces in paths" }] })), false);
  assert.equal(rejectedDraft(pr({ commits: [] })), false);
});

test("a fix closed without a merge is not opened again, a new alert of the rule is", () => {
  const g = (...ns) => ({ alerts: ns.map((number) => ({ number })) });
  const closed = [{ title: `${title} #12, #11`, mergedAt: null }, { title: `${title} #9`, mergedAt: "2026-12-22T00:00:00Z" }];
  assert.equal(turnedDown(g(11, 12), closed), true);
  assert.equal(turnedDown(g(11, 13), closed), false);
  assert.equal(turnedDown(g(9), closed), false);
  assert.equal(turnedDown(g(1), []), false);
});
