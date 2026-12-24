import assert from "node:assert/strict";
import { test } from "node:test";
import { verdict, pinBump } from "../lib/merge-green.mjs";

// flisk-sh/grow#253 (chore(gel): bump pin to 6fbcb34) sat until CodeQL, SonarCloud and the tests had all run: docs/adr/0014.
const now = Date.parse("2027-01-02T12:00:00Z");
const at = "2027-01-02T11:58:00Z";
const gel = [{ login: "flisk-gel[bot]", name: "flisk-gel[bot]" }, { login: "flisk-gel", name: "flisk-gel" }];
const bump = (over = {}) => ({
  headRefOid: "abc", pushes: [{ activity_type: "branch_creation", after: "abc", actor: { login: "flisk-gel[bot]" } }],
  createdAt: at, isDraft: false, labels: [], isCrossRepository: false, headRefName: "gel/bump-pin", baseRefName: "main",
  reviewDecision: "", mergeable: "MERGEABLE", title: "chore(gel): bump pin to 6fbcb34",
  files: [{ path: ".github/workflows/gel.yml" }, { path: ".github/workflows/endowment.yml" }],
  commits: [{ committedDate: at, authors: gel }], ...over,
});
const run = (name, conclusion, status = "completed") => ({ name, conclusion, status, started_at: at });
const GEL = "gel / GEL guards";
const ask = (pr, runs, required = [GEL]) => verdict({ pr, repo: "grow", base: "main", runs, required, now });

test("a pin bump merges once the required GEL check passed, with CodeQL and tests still running", () => {
  assert.equal(ask(bump(), [run(GEL, "success"), run("test", null, "in_progress"), run("CodeQL", null, "queued")]).verdict, "merge");
});

test("a failed check that is not required does not hold a pin bump", () => {
  assert.equal(ask(bump(), [run(GEL, "success"), run("SonarCloud", "failure")]).verdict, "merge");
});

test("a pin bump waits for the required check alone", () => {
  const v = ask(bump(), [run(GEL, null, "in_progress"), run("test", "success")]);
  assert.equal(v.verdict, "wait");
  assert.match(v.why, /GEL guards only/);
  assert.equal(ask(bump(), []).verdict, "wait");
});

test("a failed required check stops a pin bump", () => {
  assert.equal(ask(bump(), [run(GEL, "failure")]).verdict, "skip");
});

test("only an untouched pin bump takes the fast lane", () => {
  assert.equal(pinBump(bump()), true);
  assert.equal(pinBump(bump({ files: [...bump().files, { path: "src/index.ts" }] })), false);
  assert.equal(pinBump(bump({ commits: [{ committedDate: at, authors: [{ login: "someone", name: "Someone" }] }] })), false);
  assert.equal(pinBump(bump({ pushes: [{ ...bump().pushes[0], actor: { login: "someone" } }] })), false);
  assert.equal(pinBump(bump({ title: "chore(gel): bump pin to 6fbcb34 and fix tests" })), false);
  assert.equal(pinBump(bump({ headRefName: "gel/endowment" })), false);
  // a file or commit that is not a bump goes the normal way: every check, so a pending test holds it
  assert.equal(ask(bump({ files: [{ path: "src/index.ts" }] }), [run(GEL, "success"), run("test", null, "in_progress")]).verdict, "wait");
});

test("a draft or a hold label still keeps a pin bump open", () => {
  assert.equal(ask(bump({ isDraft: true }), [run(GEL, "success")]).verdict, "skip");
  assert.equal(ask(bump({ labels: [{ name: "hold" }] }), [run(GEL, "success")]).verdict, "skip");
});
