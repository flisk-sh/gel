import { test } from "node:test";
import assert from "node:assert/strict";
import { newestRuns, collectChecks } from "../lib/ctx-collect.mjs";

const run = (name, conclusion, started_at, extra = {}) => ({ name, conclusion, status: "completed", started_at, app: { slug: "github-actions" }, ...extra });

test("a run a newer one replaced does not count", () => {
  const out = newestRuns([run("selftest", "cancelled", "2026-12-21T13:00:00Z"), run("selftest", "success", "2026-12-21T13:05:00Z")]);
  assert.deepEqual(out.map((r) => r.conclusion), ["success"]);
});

test("the same name from another app is a different check", () => {
  const out = newestRuns([run("build", "success", "2026-12-21T13:00:00Z"), run("build", "failure", "2026-12-21T13:00:00Z", { app: { slug: "other" } })]);
  assert.equal(out.length, 2);
});

test("collectChecks reports the newest run only, so a cancelled duplicate is not a finding", async () => {
  const runs = [run("selftest", "cancelled", "2026-12-21T13:00:00Z"), run("selftest", "success", "2026-12-21T13:05:00Z")];
  const get = async (path) => (path.includes("check-runs") ? { check_runs: runs, total_count: runs.length } : { statuses: [] });
  const ctx = await collectChecks(get, { repo: "o/r", sha: "abc", waitS: 0 });
  assert.deepEqual(ctx.checkRuns.map((r) => r.conclusion), ["success"]);
  assert.equal(ctx.checksSettled, true);
});

test("a newer failure still counts", async () => {
  const runs = [run("selftest", "success", "2026-12-21T13:00:00Z"), run("selftest", "failure", "2026-12-21T13:05:00Z")];
  const get = async (path) => (path.includes("check-runs") ? { check_runs: runs, total_count: runs.length } : { statuses: [] });
  const ctx = await collectChecks(get, { repo: "o/r", sha: "abc", waitS: 0 });
  assert.deepEqual(ctx.checkRuns.map((r) => r.conclusion), ["failure"]);
});
