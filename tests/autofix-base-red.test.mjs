// flisk-restaurant-example#111 (2026-12-20): the fix PR's only red check also failed on main, so the alarm blamed the fix.
import { test } from "node:test";
import assert from "node:assert/strict";
import { redBecauseOfBase } from "../lib/inherited-red.mjs";

test("a PR red only with checks the default branch also fails is not the fix's fault", () => {
  assert.deepEqual(redBecauseOfBase(["smoke test"], ["smoke test", "lint"]), ["smoke test"]);
  assert.deepEqual(redBecauseOfBase(["smoke test", "smoke test"], ["smoke test"]), ["smoke test"]);
});

test("one failure of its own, an unreadable base or no failure keeps the old alarm", () => {
  assert.equal(redBecauseOfBase(["smoke test", "unit"], ["smoke test"]), null);
  assert.equal(redBecauseOfBase(["smoke test"], []), null);
  assert.equal(redBecauseOfBase([], ["smoke test"]), null);
});
