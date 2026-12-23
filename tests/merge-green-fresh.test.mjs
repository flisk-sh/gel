// #581 removed a workflow and #587 listed it: both green, and main was red for every later pull request (docs/adr/0040).
import { test } from "node:test";
import assert from "node:assert/strict";
import { freshStep, needsFresh } from "../lib/merge-green.mjs";

const merge = { verdict: "merge", why: "every check passed" };
const pr = { headRefName: "claude/gel-x" };

test("only a green agent pull request in gel is asked for today's main", () => {
  assert.equal(needsFresh(merge, pr, "gel"), true);
  assert.equal(needsFresh(merge, pr, "chat"), false);
  assert.equal(needsFresh({ verdict: "wait" }, pr, "gel"), false);
  assert.equal(needsFresh(merge, { headRefName: "gel/batch" }, "gel"), false, "its own job rebuilds that branch from main");
});

test("one behind main is updated, not merged, and the next one waits its turn", () => {
  assert.equal(freshStep(merge, { behind: 0, testing: false }), merge);
  assert.equal(freshStep(merge, { behind: 0, testing: true }), merge);
  assert.equal(freshStep(merge, { behind: 2, testing: false }).verdict, "update");
  assert.equal(freshStep(merge, { behind: 2, testing: true }).verdict, "hold");
});
