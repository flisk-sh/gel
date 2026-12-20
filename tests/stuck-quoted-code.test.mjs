import { test } from "node:test";
import assert from "node:assert/strict";
import { stuckReasons } from "../lib/stuck.mjs";

test("code a guard quotes is not read as an error (flisk-sh/gel#323)", () => {
  const why = `needs-approval: sends-data "curl -fsS --max-time "\${SHUNT_TIMEOUT:-1". Fix: keep the data on the user's machine, or ask the directory for a person's approval`;
  assert.deepEqual(stuckReasons({ unresolved: [{ file: "plugins/shunt/scripts/lib/backend.sh", line: 28, why }] }), []);
  assert.equal(stuckReasons({ unresolved: [{ file: "a", line: 1, why: "the request timed out" }] }).length, 1);
  assert.equal(stuckReasons({ unresolved: [{ file: "a", line: 1, why: "inference returned HTTP 429" }] }).length, 1);
});
