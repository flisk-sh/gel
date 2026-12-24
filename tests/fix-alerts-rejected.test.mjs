import { test } from "node:test";
import assert from "node:assert/strict";
import { rejectedFix, turnedDown } from "../lib/fix-alerts.mjs";

const title = "fix(security): change the code behind code-scanning alert";
const push = (login, after, activity_type = "push") => ({ activity_type, after, actor: { login } });
const pushes = [push("flisk-gel[bot]", "c2"), push("flisk-gel[bot]", "c1", "branch_creation")]; // newest first, as GitHub answers
const pr = (more = {}) => ({ isDraft: true, headRefOid: "c2", pushes, commits: [{ messageHeadline: `${title} #1` }], statusCheckRollup: [{ name: "test", conclusion: "FAILURE" }, { name: "lint", conclusion: "SUCCESS" }], ...more });

test("a draft the repository's own checks reject is closed", () => {
  assert.equal(rejectedFix(pr()), true);
  assert.equal(rejectedFix(pr({ statusCheckRollup: [{ context: "ci", state: "ERROR" }] })), true);
});

test("a draft is kept while checks run, when only GEL asks for a test, and when a person worked on it", () => {
  assert.equal(rejectedFix(pr({ statusCheckRollup: [{ name: "test", conclusion: "FAILURE" }, { name: "lint", conclusion: "" }] })), false);
  assert.equal(rejectedFix(pr({ statusCheckRollup: [{ name: "gel / GEL guards", conclusion: "FAILURE" }, { name: "test", conclusion: "SUCCESS" }] })), false);
  assert.equal(rejectedFix(pr({ commits: [{ messageHeadline: `${title} #1` }, { messageHeadline: "keep spaces in paths" }] })), false);
  assert.equal(rejectedFix(pr({ commits: [] })), false);
});

test("a person's amend that keeps the headline is not closed, nor is a branch with no push record", () => {
  assert.equal(rejectedFix(pr({ headRefOid: "c3", pushes: [push("octocat", "c3", "force_push"), ...pushes] })), false);
  assert.equal(rejectedFix(pr({ isDraft: false, headRefOid: "c3", pushes: [push("octocat", "c3", "force_push"), ...pushes] })), false);
  assert.equal(rejectedFix(pr({ pushes: undefined })), false);
  assert.equal(rejectedFix(pr({ headRefOid: "c3" })), false, "the record does not reach the head commit yet");
});

test("a fix closed without a merge is not opened again, a new alert of the rule is", () => {
  const g = (...ns) => ({ alerts: ns.map((number) => ({ number })) });
  const closed = [{ title: `${title} #12, #11`, mergedAt: null }, { title: `${title} #9`, mergedAt: "2026-12-22T00:00:00Z" }];
  assert.equal(turnedDown(g(11, 12), closed), true);
  assert.equal(turnedDown(g(11, 13), closed), false);
  assert.equal(turnedDown(g(9), closed), false);
  assert.equal(turnedDown(g(1), []), false);
});

test("a fix that merges itself is closed on any failed check, the scanner's and GEL's too", () => {
  for (const name of ["CodeQL", "gel / GEL guards", "test"]) assert.equal(rejectedFix(pr({ isDraft: false, statusCheckRollup: [{ name, conclusion: "FAILURE" }] })), true);
  assert.equal(rejectedFix(pr({ isDraft: false, statusCheckRollup: [{ name: "test", conclusion: "SUCCESS" }] })), false);
});
