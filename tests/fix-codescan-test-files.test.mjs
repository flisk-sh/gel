// The GEL autofix must not rewrite a test's fixture lines: #303 did, and main's selftest went red.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fixCodeScan } from "../lib/fix-codescan.mjs";
import { hitsFor as jsHits } from "../guards/html-sanitization/index.mjs";

function repo(files) {
  const root = mkdtempSync(join(tmpdir(), "gel-cs-tests-"));
  for (const [f, t] of Object.entries(files)) { mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), t); }
  return root;
}

test("a test file's fixture lines are left for a person, never rewritten", () => {
  const body = 'const t = h.replace(/<[^>]+>/g, "");\nif (u.startsWith("https://x.example")) go();\n';
  const files = ["tests/a.test.mjs", "src/b.test.js", "src/__tests__/c.js", "fixtures/d.js"];
  const root = repo(Object.fromEntries(files.map((f) => [f, body])));
  const hits = files.flatMap((f) => jsHits(f, body));
  assert.equal(hits.length, 8);
  const res = fixCodeScan("html-sanitization", root, hits);
  assert.equal(res.fixed, 0);
  assert.equal(res.unresolved.length, 8);
  assert.ok(res.unresolved.every((u) => /test file/.test(u.why)));
  for (const f of files) assert.equal(readFileSync(join(root, f), "utf8"), body);
});

test("the same lines outside tests are still fixed", () => {
  const body = 'const t = h.replace(/<[^>]+>/g, "");\nif (u.startsWith("https://x.example")) go();\n';
  const root = repo({ "src/a.js": body });
  const res = fixCodeScan("html-sanitization", root, jsHits("src/a.js", body));
  assert.equal(res.fixed, 2);
  assert.notEqual(readFileSync(join(root, "src/a.js"), "utf8"), body);
});
