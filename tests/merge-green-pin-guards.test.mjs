// flisk-sh/founder#207 merged 12 seconds before its GEL guards finished: no rule on main required them (docs/adr/0014).
import assert from "node:assert/strict";
import { test } from "node:test";
import { verdict } from "../lib/merge-green.mjs";

const now = Date.parse("2027-01-02T12:00:00Z");
const at = "2027-01-02T11:58:00Z";
const gel = [{ login: "flisk-gel[bot]", name: "flisk-gel[bot]" }];
const pr = {
  headRefOid: "abc", pushes: [{ activity_type: "branch_creation", after: "abc", actor: { login: "flisk-gel[bot]" } }],
  createdAt: at, isDraft: false, labels: [], isCrossRepository: false, headRefName: "gel/batch", baseRefName: "main",
  reviewDecision: "", mergeable: "MERGEABLE", title: "chore(gel): batched changes (pin 52f1593)",
  files: [{ path: ".github/workflows/gel.yml" }], commits: [{ messageHeadline: "chore(gel): bump pin to 52f1593", committedDate: at, authors: gel }],
};
const run = (name, conclusion, status = "completed") => ({ name, conclusion, status, started_at: at });
const GEL = "gel / GEL guards";
const ask = (runs, required = []) => verdict({ pr, repo: "founder", base: "main", runs, required, now }).verdict;

test("with no required check a pin still waits for the GEL guards, and for nothing else", () => {
  assert.equal(ask([run(GEL, null, "in_progress")]), "wait");
  assert.equal(ask([run(GEL, "success"), run("test", null, "in_progress")]), "merge");
  assert.equal(ask([run(GEL, "failure")]), "skip");
});

test("guards that have not started yet are waited for", () => {
  assert.equal(ask([]), "wait");
  assert.equal(ask([run("test", "success")]), "wait");
});

test("a repo that requires another check waits for both", () => {
  assert.equal(ask([run("CI passed", "success"), run(GEL, null, "queued")], ["CI passed"]), "wait");
  assert.equal(ask([run("CI passed", null, "queued"), run(GEL, "success")], ["CI passed"]), "wait");
  assert.equal(ask([run("CI passed", "success"), run(GEL, "success")], ["CI passed"]), "merge");
});

test("a repo that runs the guards in its own job, named gel, is not held for the usual name", () => {
  assert.equal(ask([run("gel", "success")]), "merge");
  assert.equal(ask([run("gel", null, "in_progress")]), "wait");
  assert.equal(ask([run("gel", "success")], ["gel"]), "merge");
});
