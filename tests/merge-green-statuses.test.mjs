import { test } from "node:test";
import assert from "node:assert/strict";
import { readStatuses } from "../lib/merge-green.mjs";

const refused = () => { throw Object.assign(new Error("failed"), { stderr: "gh: Resource not accessible by integration (HTTP 403)" }); };
const other = () => { throw new Error("HTTP 502"); };
const second = () => "second";

test("the second token reads statuses only when the App is refused", () => {
  assert.equal(readStatuses(() => "first", second), "first");
  assert.equal(readStatuses(refused, second), "second");
  assert.throws(() => readStatuses(other, second), /502/);
});

test("without a second token, or when it is refused too, nothing counts as passed unless the caller says what to use", () => {
  assert.throws(() => readStatuses(refused, undefined));
  assert.throws(() => readStatuses(refused, refused));
  assert.deepEqual(readStatuses(refused, refused, () => ({ statuses: [] })), { statuses: [] });
  assert.deepEqual(readStatuses(refused, undefined, () => ({ statuses: [] })), { statuses: [] });
  assert.throws(() => readStatuses(other, refused, () => ({ statuses: [] })), /502/, "another error is never taken as no statuses");
  assert.throws(() => readStatuses(refused, other, () => ({ statuses: [] })), /502/);
});
