import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { refusal } from "../lib/fix-alerts.mjs";

test("a rate limit is waited for, only a missing permission stops the run", () => {
  assert.equal(refusal("gh: API rate limit exceeded for installation ID 1. (HTTP 403)"), "wait");
  assert.equal(refusal("gh: You have exceeded a secondary rate limit. (HTTP 403)"), "wait");
  assert.equal(refusal("gh: Too Many Requests (HTTP 429)"), "wait");
  assert.equal(refusal("gh: Resource not accessible by integration (HTTP 403)"), "permission");
  assert.equal(refusal("gh: Alert is not supported by autofix. (HTTP 422)"), "other");
  assert.equal(refusal("gh: Forbidden (HTTP 403)"), "other");
  assert.equal(refusal(undefined), "other");
});

test("the job does not read every 403 as a missing permission", () => {
  assert.doesNotMatch(readFileSync(new URL("../scripts/alert-fix.mjs", import.meta.url), "utf8"), /HTTP 403/);
});
