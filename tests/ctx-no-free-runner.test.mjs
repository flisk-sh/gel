// GEL held a runner for 6 minutes while the checks it waited for had none (docs/adr/0033).
import { test } from "node:test";
import assert from "node:assert/strict";
import { collectChecks } from "../lib/ctx-collect.mjs";

// a clock that only sleep() moves, and the check runs GitHub would answer at each moment
const wait = async (at, opts = {}) => {
  let t = Date.parse("2026-12-23T14:00:00Z");
  const start = t;
  const get = async (path) => { const check_runs = at((t - start) / 1000); return path.includes("check-runs") ? { check_runs, total_count: check_runs.length } : { statuses: [] }; };
  const ctx = await collectChecks(get, { repo: "o/r", sha: "abc", waitS: 360, now: () => t, sleep: async (ms) => { t += ms; }, ...opts });
  return { ctx, seconds: (t - start) / 1000 };
};
const job = (status, extra = {}) => ({ id: 1, name: "test", status, conclusion: status === "completed" ? "success" : null, app: { slug: "github-actions" }, ...extra });

test("a job queued for a minute has no free runner: GEL gives its own back and says what is pending", async () => {
  const { ctx, seconds } = await wait(() => [job("queued")]);
  assert.equal(seconds, 60);
  assert.equal(ctx.checksSettled, false);
  assert.deepEqual(ctx.pendingChecks, ["test"]);
});

test("time the job was queued before GEL started counts", async () => {
  const { seconds } = await wait(() => [job("queued", { started_at: "2026-12-23T13:55:00Z" })]);
  assert.equal(seconds, 0);
});

test("a job that runs is waited for, also when it started late", async () => {
  const { ctx, seconds } = await wait((s) => [job(s < 40 ? "queued" : s < 200 ? "in_progress" : "completed")]);
  assert.equal(seconds, 200);
  assert.equal(ctx.checksSettled, true);
});

test("another app's queued check needs no runner of ours, so it is waited for", async () => {
  const { seconds } = await wait((s) => [job(s < 120 ? "queued" : "completed", { app: { slug: "sonarqubecloud" } })]);
  assert.equal(seconds, 120);
});

test("a repository that blocks on pending checks waits to the end", async () => {
  const { seconds } = await wait(() => [job("queued")], { queuedS: Infinity });
  assert.equal(seconds, 360);
});
