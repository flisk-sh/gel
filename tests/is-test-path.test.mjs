import { test } from "node:test";
import assert from "node:assert/strict";
import { isTestPath } from "../lib/fs.mjs";

// The two alternatives (a test folder, a .test/.spec file) are grouped explicitly (SonarCloud S5850);
// this pins that grouping so a later edit cannot change which paths count as tests.
test("a path inside a test folder is a test path", () => {
  for (const p of ["tests/a.mjs", "src/__tests__/a.js", "test/x/y.js", "a/fixtures/b.json", "testdata/c.txt"]) assert.equal(isTestPath(p), true, p);
});

test("a .test or .spec file is a test path", () => {
  for (const p of ["a.test.mjs", "src/b.spec.ts"]) assert.equal(isTestPath(p), true, p);
});

test("other paths are not test paths", () => {
  for (const p of ["lib/fs.mjs", "src/contest/a.js", "latest.mjs", "a.test", "spec.mjs"]) assert.equal(isTestPath(p), false, p);
});
