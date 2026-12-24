import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { lastFullRun, mergeDue, mayBeatAgain } from "../lib/heartbeat.mjs";

const now = new Date("2026-12-23T18:00:00Z");

test("a merge run starts when the last one is a beat old, or there is none", () => {
  const at = (created_at) => [{ event: "workflow_dispatch", conclusion: "success", created_at }];
  assert.equal(mergeDue(at("2026-12-23T16:49:28Z"), now), true);
  assert.equal(mergeDue(at("2026-12-23T17:45:00Z"), now), true);
  assert.equal(mergeDue(at("2026-12-23T17:50:00Z"), now), false);
  assert.equal(mergeDue([], now), true);
  assert.equal(mergeDue(undefined, now), true);
});

test("a run after dogfood and a cancelled run do not count as the last merge run", () => {
  // 2026-12-24: runs like these kept every beat from 19:38 to 23:15 UTC from starting the merge job
  const noise = [
    { event: "workflow_run", conclusion: "success", created_at: "2026-12-23T17:58:00Z" },
    { event: "workflow_dispatch", conclusion: "cancelled", created_at: "2026-12-23T17:55:00Z" },
  ];
  const full = (created_at, conclusion = "success") => ({ event: "schedule", conclusion, created_at });
  assert.equal(mergeDue(noise, now), true);
  assert.equal(mergeDue([...noise, full("2026-12-23T17:30:00Z")], now), true);
  assert.equal(mergeDue([...noise, full("2026-12-23T17:50:00Z", null)], now), false, "one that still runs counts");
});

test("a run that serves gel alone, or was cancelled, does not postpone the full merge run", () => {
  const run = (event, created_at, conclusion = "success") => ({ event, created_at, conclusion });
  // 2026-12-24, 23:15 UTC: dogfood runs kept every beat since 19:37 from starting one
  const busy = [
    run("workflow_run", "2026-12-23T17:59:00Z", null),
    run("workflow_dispatch", "2026-12-23T17:55:00Z", "cancelled"),
    run("workflow_run", "2026-12-23T17:50:00Z"),
    run("schedule", "2026-12-23T17:30:00Z"),
  ];
  assert.equal(lastFullRun(busy), "2026-12-23T17:30:00Z");
  assert.equal(mergeDue(lastFullRun(busy), now), true);
  // one that waits or runs has no conclusion yet, and counts
  assert.equal(mergeDue(lastFullRun([run("workflow_dispatch", "2026-12-23T17:55:00Z", null), ...busy]), now), false);
  assert.equal(lastFullRun(busy.slice(0, 3)), undefined);
  assert.equal(lastFullRun(undefined), undefined);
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
