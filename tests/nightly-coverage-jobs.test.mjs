// The check crashed on a job cancelled before its first step: GitHub has no log for it and answers 404 (2026-12-20).
import { test } from "node:test";
import assert from "node:assert/strict";
import { jobRecord } from "../lib/nightly-coverage.mjs";

const missing = () => { throw Object.assign(new Error("Command failed"), { stderr: "gh: HTTP 404\n" }); };
const ran = { id: 1, status: "completed", conclusion: "cancelled", steps: [{ name: "x" }] };

test("a job that never ran is not asked for a log", () => {
  assert.equal(jobRecord({ ...ran, steps: [] }, missing), null);
  assert.equal(jobRecord({ ...ran, conclusion: "skipped" }, missing), null);
});

test("a job that ran is read, waited for while its log is not stored, and other errors are not swallowed", () => {
  assert.deepEqual(jobRecord(ran, () => "log"), { status: "completed", log: "log" });
  assert.equal(jobRecord(ran, missing).status, "log not stored yet");
  assert.equal(jobRecord({ ...ran, status: "queued" }, missing).status, "queued");
  assert.throws(() => jobRecord(ran, () => { throw new Error("HTTP 403"); }), /403/);
});
