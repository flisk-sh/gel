import { test } from "node:test";
import assert from "node:assert/strict";
import { readStatuses } from "../lib/merge-green.mjs";

const refused = () => { throw Object.assign(new Error("failed"), { stderr: "gh: Resource not accessible by personal access token (HTTP 403)" }); };
const other = () => { throw new Error("HTTP 502"); };
const none = () => ({ statuses: [] });

test("when neither token can read statuses, the caller's fallback decides", () => {
  assert.deepEqual(readStatuses(refused, refused, none), { statuses: [] });
  assert.deepEqual(readStatuses(refused, undefined, none), { statuses: [] });
});

test("without a fallback the refusal stands", () => {
  assert.throws(() => readStatuses(refused, refused));
  assert.throws(() => readStatuses(refused, undefined));
});

test("any other error is never taken as no statuses", () => {
  assert.throws(() => readStatuses(other, refused, none), /502/);
  assert.throws(() => readStatuses(refused, other, none), /502/);
});
