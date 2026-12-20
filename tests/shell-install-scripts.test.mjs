import { test } from "node:test";
import assert from "node:assert/strict";
import { hitsFor } from "../guards/shell-install-scripts/index.mjs";

test("a long run of spaces does not make the guard backtrack", { timeout: 5_000 }, () => {
  const started = performance.now();
  assert.deepEqual(hitsFor("a.sh", `x${" ".repeat(60_000)}y`), []);
  assert.ok(performance.now() - started < 1_000);
});
