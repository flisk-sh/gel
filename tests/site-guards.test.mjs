import { test } from "node:test";
import assert from "node:assert/strict";
import { GUARD_NAMES } from "../lib/guards.mjs";
import { GROUPS } from "../site/guards-data.mjs";

// site/build.mjs throws on a guard the site does not list, and only the site build would say so: fail here instead.
test("every guard is on the site exactly once", () => {
  const listed = GROUPS.flatMap((g) => g[3].map((x) => x[0]));
  assert.deepEqual([...listed].sort(), [...GUARD_NAMES].sort(), "add its card, guards/<name>/check.json");
});
