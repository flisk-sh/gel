import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mergeDue, mayBeatAgain } from "../lib/heartbeat.mjs";

const now = new Date("2026-12-23T18:00:00Z");

test("a merge run starts when the last one is a beat old, or there is none", () => {
  assert.equal(mergeDue("2026-12-23T16:49:28Z", now), true);
  assert.equal(mergeDue("2026-12-23T17:45:00Z", now), true);
  assert.equal(mergeDue("2026-12-23T17:50:00Z", now), false);
  assert.equal(mergeDue(undefined, now), true);
});

test("a run that was not held starts no next beat", () => {
  assert.equal(mayBeatAgain("2026-12-23T17:59:30Z", now), false);
  assert.equal(mayBeatAgain("2026-12-23T17:45:00Z", now), true);
});

test("the workflow is held by the environment, can dispatch, and can be dispatched", () => {
  const yml = readFileSync(new URL("../.github/workflows/heartbeat.yml", import.meta.url), "utf8");
  for (const line of [/^ {4}environment: heartbeat\b/m, /^ {6}actions: write$/m, /^ {2}workflow_dispatch:$/m, /cancel-in-progress: false/])
    assert.match(yml, line);
});
