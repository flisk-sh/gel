import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fixCodeScan } from "../lib/fix-codescan.mjs";
import { hitsFor } from "../guards/shell-install-scripts/index.mjs";

// flisk-sh/gel#369: the guard names the first line of a `\` continued command, the install sits on a later line
const SH = 'timeout "$T" \\\n  bun install $args \\\n  --concurrent-task\n';
const repo = (files) => {
  const root = mkdtempSync(join(tmpdir(), "gel-shell-cont-"));
  for (const [f, text] of Object.entries(files)) { mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), text); }
  return root;
};

test("an install on a continuation line of a shell command gets --ignore-scripts", () => {
  const root = repo({ "ci/install.sh": SH });
  const findings = hitsFor("ci/install.sh", SH);
  assert.equal(findings.length, 1);
  const res = fixCodeScan("shell-install-scripts", root, findings);
  assert.equal(res.fixed, 1);
  assert.deepEqual(res.unresolved, []);
  const out = readFileSync(join(root, "ci/install.sh"), "utf8");
  assert.match(out, /bun install --ignore-scripts \$args/);
  assert.deepEqual(hitsFor("ci/install.sh", out), []);
});

test("a one-line install is still fixed", () => {
  const one = "bun install\n";
  const root = repo({ "a.sh": one });
  const res = fixCodeScan("shell-install-scripts", root, hitsFor("a.sh", one));
  assert.equal(res.fixed, 1);
  assert.equal(readFileSync(join(root, "a.sh"), "utf8"), "bun install --ignore-scripts\n");
});
