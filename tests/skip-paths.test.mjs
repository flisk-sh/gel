import { test } from "node:test";
import assert from "node:assert/strict";
import { hitsFor } from "../guards/os-command-path/index.mjs";

test("os-command-path still skips vendored, built and generated files", () => {
  const bad = 'import { execSync } from "node:child_process";\nexecSync("git status");\n';
  assert.ok(hitsFor("src/a.mjs", bad).length > 0);
  for (const f of ["node_modules/x/a.mjs", "a/dist/b.js", "public/_app/c.js", "lib/d.min.js", "lib/e.generated.mjs"]) assert.equal(hitsFor(f, bad).length, 0, f);
});
