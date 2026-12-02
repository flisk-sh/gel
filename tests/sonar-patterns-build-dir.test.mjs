import { test } from "node:test";
import assert from "node:assert/strict";
import { hitsFor } from "../guards/sonar-patterns/index.mjs";

const SH = "#!/usr/bin/env bash\nif [ -f x ]; then echo hi; fi\n";

test("a shell script under scripts/build/ is scanned", () => {
  assert.equal(hitsFor("scripts/build/detect.sh", SH).length, 1);
});

test("shell under node_modules, vendor and dist is still skipped", () => {
  for (const d of ["node_modules/x", "vendor/x", "dist/x"]) assert.equal(hitsFor(`${d}/run.sh`, SH).length, 0);
});

test("a bare sort in a build/ folder of JS is still skipped", () => {
  assert.equal(hitsFor("build/out.js", "export const k = (e) => [...e].sort();\n").length, 0);
});
