// The sonar-patterns job looked at flisk-cli alone for weeks and was green while 34 other repos had findings (flisk-sh/gel#595).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sortLine } from "../lib/fix-sonar.mjs";

const workflow = readFileSync(new URL("../.github/workflows/autofix.yml", import.meta.url), "utf8");

test("no autofix job has a repository of its own: without the input it reads the whole org", () => {
  const repos = workflow.split("\n").map((l) => l.trim()).filter((l) => l.startsWith("REPO:"));
  assert.ok(repos.length > 5);
  for (const l of repos) assert.equal(l, "REPO: ${{ inputs.repo }}");
  const runs = workflow.split("\n").filter((l) => l.includes("node scripts/autofix.mjs"));
  assert.ok(runs.length > 5);
  for (const l of runs) assert.doesNotMatch(l, / --repo "\$REPO"(?!\})/, "an empty --repo is not the whole org");
});

test("the rewritten sort gives the order it gave before, for every type", () => {
  const sorted = (line, xs) => new Function("xs", `return ${line}`)([...xs]);
  for (const xs of [[10, 9, 1, 100], ["b", "B", "a", "ä", "10", "9"], [3, "20", null, undefined, true, 1], [[2, "b"], [10, "a"]], [-1, -20, 5]]) {
    assert.deepEqual(sorted(sortLine("[...xs].sort()"), xs), [...xs].sort());
    assert.deepEqual(sorted(sortLine("[...xs].toSorted()"), xs), [...xs].sort());
  }
});

test("the short form is only for what is always strings", () => {
  assert.match(sortLine("const k = Object.keys(o).sort();"), /sort\(\(a, b\) => \(a < b/);
  assert.match(sortLine("readdirSync(dir).sort()"), /sort\(\(a, b\) => \(a < b/);
  assert.match(sortLine("Object.keys(o).map(Number).sort()"), /String\(a\)/);
  assert.match(sortLine("Object.values(o).sort()"), /String\(a\)/);
  assert.equal(sortLine("  .sort()"), null);
});
