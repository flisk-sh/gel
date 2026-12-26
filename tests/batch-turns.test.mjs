// A capped batch run must reach every repo in the end (docs/batch-branch.md, "Every repo gets a turn").
import { test } from "node:test";
import assert from "node:assert/strict";
import { inTurn } from "../lib/batch/plan.mjs";

test("a capped run takes the repos in turn, so none waits longer than one round", () => {
  const names = Array.from({ length: 131 }, (_, i) => `r${String(i).padStart(3, "0")}`);
  const seen = new Set();
  for (let run = 0; run < 6; run++) {
    // the last bumped repos come first in `gh repo list`: that order must not matter
    const listed = [...names].sort((a, b) => seen.has(b) - seen.has(a)).map((name) => ({ name }));
    for (const r of inTurn(listed, new Date(Date.UTC(2026, 11, 26, 6 * run, 29)), 25).slice(0, 25)) seen.add(r.name);
  }
  assert.equal(seen.size, names.length);
});

test("every repo is first at some time, also when the cap divides the number of repos", () => {
  const repos = Array.from({ length: 125 }, (_, i) => ({ name: `r${String(i).padStart(3, "0")}` }));
  const first = new Set(repos.map((_, run) => inTurn(repos, new Date(run * 6 * 3600_000), 25)[0].name));
  assert.equal(first.size, repos.length);
});

test("a run without a cap goes by name", () => {
  assert.deepEqual(inTurn([{ name: "b" }, { name: "a" }], new Date(), Infinity).map((r) => r.name), ["a", "b"]);
  assert.deepEqual(inTurn([], new Date(), 25), []);
});
