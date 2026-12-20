import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fixCodeScan, isTestFile } from "../lib/fix-codescan.mjs";
import { hitsFor } from "../guards/html-sanitization/index.mjs";

const BAD = 'const t = h.replace(/<[^>]+>/g, "");\n';
const repo = (files) => {
  const root = mkdtempSync(join(tmpdir(), "gel-test-inputs-"));
  for (const [f, text] of Object.entries(files)) { mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), text); }
  return root;
};

test("test and fixture files are recognised; source files are not", () => {
  for (const f of ["tests/a.test.mjs", "src/__tests__/b.ts", "test/c.js", "spec/d.js", "fixtures/e.js", "src/f.spec.tsx", "lib/g.test.ts"]) assert.equal(isTestFile(f), true, f);
  for (const f of ["src/latest.js", "lib/contest.mjs", "guards/testing/index.mjs", "src/spectrum.ts"]) assert.equal(isTestFile(f), false, f);
});

test("the code-scan fix leaves a test file's bad input alone and still fixes the source file", () => {
  const root = repo({ "tests/strip.test.mjs": BAD, "src/strip.js": BAD });
  const findings = [...hitsFor("tests/strip.test.mjs", BAD), ...hitsFor("src/strip.js", BAD)];
  assert.equal(findings.length, 2);
  const res = fixCodeScan("html-sanitization", root, findings);
  assert.equal(readFileSync(join(root, "tests/strip.test.mjs"), "utf8"), BAD);
  assert.notEqual(readFileSync(join(root, "src/strip.js"), "utf8"), BAD);
  assert.equal(res.fixed, 1);
  assert.deepEqual(res.unresolved.map((u) => u.file), ["tests/strip.test.mjs"]);
});
