import { test } from "node:test";
import assert from "node:assert/strict";
import { cardOf } from "../lib/guards.mjs";
import { appliesTo } from "../lib/kinds.mjs";

test("worker-date applies only to a Worker, and only where a floor is set", () => {
  const card = cardOf("worker-date"), worker = new Set(["worker"]);
  assert.equal(appliesTo(card, worker, { worker_date_floor: "2026-11-01" }), true);
  assert.equal(appliesTo(card, worker, {}), false);
  assert.equal(appliesTo(card, new Set(["cli"]), { worker_date_floor: "2026-11-01" }), false);
});
