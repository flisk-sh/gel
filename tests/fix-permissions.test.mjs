import { test } from "node:test";
import assert from "node:assert/strict";
import { movePermissions } from "../lib/fix-permissions.mjs";
import { hitsFor } from "../guards/workflow-job-permissions/index.mjs";

const fix = (y) => movePermissions(y.split("\n"));

test("moves the block to jobs without one and keeps a job's own", () => {
  const out = fix("on: push\npermissions:\n  contents: write\n  id-token: write\njobs:\n  a:\n    runs-on: x\n  b:\n    permissions:\n      contents: read\n    runs-on: x\n").join("\n");
  assert.equal(out, "on: push\npermissions: {}\njobs:\n  a:\n    permissions:\n      contents: write\n      id-token: write\n    runs-on: x\n  b:\n    permissions:\n      contents: read\n    runs-on: x\n");
  assert.deepEqual(hitsFor(".github/workflows/a.yml", out), []);
});

test("leaves inline forms", () => {
  assert.equal(typeof fix("permissions: write-all\njobs:\n  a:\n    runs-on: x\n"), "string");
});
