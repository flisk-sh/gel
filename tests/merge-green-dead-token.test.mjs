import { test } from "node:test";
import assert from "node:assert/strict";
import { readStatuses } from "../lib/merge-green.mjs";

const fail = (stderr) => () => { throw Object.assign(new Error("gh failed"), { stderr }); };
const refused = fail("gh: Resource not accessible by integration (HTTP 403)");
const dead = fail("gh: Bad credentials (HTTP 401)");

test("an expired second token is one that cannot read, not a failure of the pull request", () => {
  assert.deepEqual(readStatuses(refused, dead, () => ({ statuses: [] })), { statuses: [] });
});

test("without a way to decide on check runs alone, the refusal stands", () => {
  assert.throws(() => readStatuses(refused, dead), /gh failed/);
});

test("a bad first token still fails", () => {
  assert.throws(() => readStatuses(dead, undefined, () => ({ statuses: [] })), /gh failed/);
});
