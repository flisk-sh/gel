import { test } from "node:test";
import assert from "node:assert/strict";
import { missedTitle, jobLog, expectedSince, reachedIn, plan, marker } from "../lib/nightly-coverage.mjs";

const repos = ["flisk-sh/flisk-cli", "flisk-sh/analytics"];
const since = new Date("2026-12-21T04:41:00Z");
const line = (r) => `mcp-server\tUNKNOWN STEP\t2026-12-21T10:00:00.1Z - ${r}: not better (0 -> 0), no PR`;

test("the nightly is expected 8 hours after its time, not before", () => {
  assert.equal(expectedSince(new Date("2026-12-21T12:40:00Z")).toISOString(), "2026-12-20T04:41:00.000Z");
  assert.equal(expectedSince(new Date("2026-12-21T12:42:00Z")).toISOString(), since.toISOString());
});

test("a job that timed out after the first repo leaves the second to retry, up to 3 times a night", () => {
  const jobs = [{ status: "completed", log: `${line(repos[0])}\n##[error]The operation was canceled.` }];
  assert.deepEqual(plan({ repos, jobs, alarms: {}, since }).map((p) => p.action), ["reached", "retry"]);
  assert.equal(plan({ repos, jobs, alarms: { [repos[1]]: marker(since, 3) }, since })[1].action, "still-missed");
  assert.equal(plan({ repos, jobs, alarms: { [repos[1]]: marker(since, 1) }, since })[1].attempt, 2);
  assert.equal(plan({ repos, jobs, alarms: { [repos[1]]: marker(new Date("2026-12-20T04:41:00Z")) }, since })[1].action, "retry");
});

test("no run at all retries every repo, and a running one is waited for", () => {
  assert.deepEqual(plan({ repos, jobs: [], alarms: {}, since }).map((p) => p.action), ["retry", "retry"]);
  assert.deepEqual(plan({ repos, jobs: [{ status: "in_progress", log: "" }], alarms: {}, since }).map((p) => p.action), ["wait", "wait"]);
});

test("a run stopped by the PR cap left the repos on purpose, and a name is not matched by its prefix", () => {
  assert.deepEqual(reachedIn("Stopped by the brake: cap", repos), repos);
  assert.deepEqual(reachedIn(line("flisk-sh/analytics-extra"), repos), []);
});

test("a job log is asked for with the flag a new gh needs, and without it from one that does not know it", () => {
  const seen = [];
  assert.equal(jobLog((a) => { seen.push(a); return "log"; }, "o/r", 7), "log");
  assert.ok(seen[0].includes("--allow-escape-sequences"));
  const old = (a) => { if (a.length > 2) throw Object.assign(new Error("x"), { stderr: "unknown flag: --allow-escape-sequences" }); return "old"; };
  assert.equal(jobLog(old, "o/r", 7), "old");
  assert.throws(() => jobLog(() => { throw new Error("HTTP 403"); }, "o/r", 7), /403/);
});

test("a miss is raised under the title the daily fixer reads, apart from the fixer's own stuck alarm", () => {
  assert.ok(missedTitle("o/r").startsWith("GEL autofix stuck:"));
  assert.ok(!missedTitle("o/r").startsWith("GEL autofix stuck: mcp-server in"));
});
