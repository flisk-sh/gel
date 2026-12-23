// The first site-chrome batch: chat#1143 and host#198 were held for having no test, and jobs#113 opened an API's baseline policy.
import { test } from "node:test";
import assert from "node:assert/strict";
import { run } from "../guards/tests-with-change/index.mjs";
import { openCsp } from "../lib/site-chrome.mjs";

test("a gel/batch pull request is not asked for a test, another branch is", () => {
  const changes = [{ file: "src/index.js", status: "M" }];
  assert.equal(run({ changes, ctx: { prHead: "gel/batch" } }).pass, true);
  assert.equal(run({ changes, ctx: { prHead: "claude/x" } }).pass, false);
});

test("a policy where nothing loads and nothing is listed is left as it is", () => {
  const same = `h.set("content-security-policy", "default-src 'none'; frame-ancestors 'self'; base-uri 'none'");`;
  assert.equal(openCsp(same), same);
});
