// TEST_FILE (lib/fix-codescan.mjs) names the files the html-sanitization fixer leaves as written. Its alternatives are
// grouped (SonarCloud S5850): a test folder anywhere in the path, or a .test/.spec suffix, and nothing else.
import { test } from "node:test";
import assert from "node:assert/strict";
import { TEST_FILE } from "../lib/fix-codescan.mjs";

test("a file in a tests, test, __tests__ or e2e folder is a test file, at any depth", () => {
  for (const f of ["tests/a.mjs", "test/a.js", "src/__tests__/a.ts", "e2e/login.js", "packages/web/tests/deep/a.mjs"]) assert.equal(TEST_FILE.test(f), true, f);
});

test("a .test or .spec file is a test file wherever it is", () => {
  for (const f of ["src/a.test.ts", "a.spec.js", "lib/x/y.test.mjs"]) assert.equal(TEST_FILE.test(f), true, f);
});

test("other files, and names that only contain the words, are not test files", () => {
  for (const f of ["src/a.ts", "lib/latest/a.mjs", "mytests/a.js", "src/contest.js", "docs/a.test.md.txt", "a.testing.js"]) assert.equal(TEST_FILE.test(f), false, f);
});
