import { test } from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { lastFire, scheduled, overdue } from "../lib/schedule-watchdog.mjs";

const at = (s) => new Date(s);

test("lastFire finds the newest cron time at or before now", () => {
  assert.equal(lastFire("*/15 * * * *", at("2026-12-21T00:39:30Z")).toISOString(), "2026-12-21T00:30:00.000Z");
  assert.equal(lastFire("17 */6 * * *", at("2026-12-21T00:39:00Z")).toISOString(), "2026-12-21T00:17:00.000Z");
  assert.equal(lastFire("50 */3 * * *", at("2026-12-21T00:39:00Z")).toISOString(), "2026-12-20T21:50:00.000Z");
  assert.equal(lastFire("7,37 * * * *", at("2026-12-21T00:39:00Z")).toISOString(), "2026-12-21T00:37:00.000Z");
  assert.equal(lastFire("47 5,11,17,23 * * *", at("2026-12-21T00:39:00Z")).toISOString(), "2026-12-20T23:47:00.000Z");
  // 2026-12-21 is a Monday; "1,4" means Monday or Thursday
  assert.equal(lastFire("29 6 * * 1,4", at("2026-12-21T00:39:00Z")).toISOString(), "2026-12-17T06:29:00.000Z");
});

test("a workflow GitHub skipped is overdue; one that ran, or is within grace, is not", () => {
  const now = at("2026-12-21T00:39:00Z");
  // bump-pins: due 00:17, last ran 21:38, and 22 minutes is inside the 30-minute grace
  assert.equal(overdue(["17 */6 * * *"], "2026-12-20T21:38:06Z", now), false);
  assert.equal(overdue(["17 */6 * * *"], "2026-12-20T21:38:06Z", at("2026-12-21T00:50:00Z")), true);
  // red-defaults: due 21:50, last ran 22:57 (late, but it ran)
  assert.equal(overdue(["50 */3 * * *"], "2026-12-20T22:57:46Z", now), false);
  // autofix hourly: due 23:23, last run 22:35
  assert.equal(overdue(["41 4 * * *", "23 * * * *"], "2026-12-20T22:35:42Z", at("2026-12-21T00:00:00Z")), true);
  assert.equal(overdue(["23 * * * *"], null, at("2026-12-21T00:00:00Z")), true);
});

test("a job due every 15 minutes is overdue too, once a fire older than the grace has no run", () => {
  const now = new Date("2026-12-25T21:59:00Z"); // the quota gate: last run 19:50, next one 23:27
  assert.equal(overdue(["4,19,34,49 * * * *"], "2026-12-25T19:50:25Z", now), true);
  assert.equal(overdue(["4,19,34,49 * * * *"], "2026-12-25T21:20:00Z", now), false);
});
test("only scheduled workflows that can be dispatched are watched", () => {
  assert.deepEqual(scheduled("a.yml", 'on:\n  schedule:\n    - cron: "17 * * * *"\n  workflow_dispatch:\njobs: {}\n'), { file: "a.yml", crons: ["17 * * * *"] });
  assert.equal(scheduled("b.yml", 'on:\n  schedule:\n    - cron: "17 * * * *"\njobs: {}\n'), null);
  assert.equal(scheduled("c.yml", "on:\n  push:\n  workflow_dispatch:\njobs: {}\n"), null);
});

test("a newer watchdog run waits for the running one instead of cancelling it (a cancelled check turns main red)", () => {
  const workflow = readFileSync(new URL("../.github/workflows/schedule-watchdog.yml", import.meta.url), "utf8");
  assert.match(workflow, /^ {2}group: schedule-watchdog$/m);
  assert.match(workflow, /^ {2}cancel-in-progress: false$/m);
});
