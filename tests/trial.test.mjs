// A new rule is tried in two repositories first (docs/adr/0075).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { budget } from "../lib/brakes.mjs";
import { TRIAL_QUERY, trialCap, trialOf } from "../lib/trial.mjs";

const loop = { merge: false, authors: ["GEL autofix"] };
const pr = (repo, over = {}) => ({ repo, title: "t", state: "MERGED", headRefName: "gel/fix-x", objections: 0, rebuilds: 0, commits: [loop], ...over });

test("a rule is on trial until fixes merged as opened in two repositories", () => {
  assert.deepEqual(trialOf("x", []), { on: true, proven: 0 });
  assert.deepEqual(trialOf("x", [pr("o/a"), pr("o/a")]), { on: true, proven: 1 }, "twice in one repository is one repository");
  assert.deepEqual(trialOf("x", [pr("o/a"), pr("o/b")]), { on: false, proven: 2 });
});

test("a fix that needed rework, is open, or belongs to another rule proves nothing", () => {
  assert.equal(trialOf("x", [pr("o/a"), pr("o/b", { objections: 1 }), pr("o/c", { state: "OPEN" }), pr("o/d", { headRefName: "gel/fix-x-y" })]).proven, 1);
  assert.equal(trialOf("x", null).on, true, "unknown is not proven");
});

test("on trial two are open at most, and a rejected one keeps its place", () => {
  const allow = (trial, n) => budget({ max: 15, ...trialCap(trial, { wip: 10, ...n }) }).allow;
  assert.equal(allow({ on: true }, { open: 0, rejected: 0 }), 2);
  assert.equal(allow({ on: true }, { open: 0, rejected: 1 }), 1);
  assert.equal(allow({ on: true }, { open: 0, rejected: 2 }), 0);
  assert.equal(allow({ on: false }, { open: 1, rejected: 2 }), 9, "a proven rule keeps the caps it had");
  assert.equal(trialCap({ on: true }, { wip: 1, open: 0, rejected: 0 }).wip, 1, "a lower cap stays");
});

test("the loop asks for the trial before it counts what it may open", () => {
  const src = readFileSync(new URL("../scripts/autofix.mjs", import.meta.url), "utf8");
  assert.match(src, /trialOf\(FIXER, fixesSoFar\(\)\)[\s\S]*trialCap\([\s\S]*budget\(/);
  assert.match(TRIAL_QUERY, /reviews\(.*commits\(/);
});
