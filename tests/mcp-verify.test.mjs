import { test } from "node:test";
import assert from "node:assert/strict";
import { regressions, verdictFor } from "../scripts/mcp-verify.mjs";

const step = (name, ok, extra = {}) => ({ step: name, ok, required: true, status: ok ? 200 : 500, ...extra });

test("a step that passed before and fails live is a regression; one that already failed is not", () => {
  const before = { steps: [step("initialize", true), step("prompts/list", false)], tools: [{ name: "a" }] };
  assert.deepEqual(regressions(before, { steps: [step("initialize", true), step("prompts/list", false)], tools: [{ name: "a" }] }), []);
  assert.deepEqual(regressions(before, { steps: [step("initialize", false, { error: "boom" }), step("prompts/list", false)], tools: [{ name: "a" }] }), ["initialize: passed before, now HTTP 500 (boom)"]);
  assert.deepEqual(regressions(before, { steps: [step("initialize", true)], tools: [] }), ["tools/list: 1 tools before, 0 now"]);
  assert.deepEqual(regressions(before, { steps: [{ step: "discover", ok: false, required: false }], tools: [{ name: "a" }] }), [], "optional steps never count");
});

test("the verdict waits for a running deploy, reverts a failed one, and probes after", () => {
  assert.equal(verdictFor({ deploy: "pending", minutesSinceMerge: 5 }), "wait");
  assert.equal(verdictFor({ deploy: "failure", minutesSinceMerge: 5 }), "revert");
  assert.equal(verdictFor({ deploy: "success", minutesSinceMerge: 5 }), "probe");
  assert.equal(verdictFor({ deploy: "none", minutesSinceMerge: 30 }), "wait");
  assert.equal(verdictFor({ deploy: "none", minutesSinceMerge: 90 }), "probe");
});
