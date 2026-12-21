import { test } from "node:test";
import assert from "node:assert/strict";
import { withChrome } from "../lib/cdp.mjs";

// A CI run once hung for its whole 60s test timeout: Chrome was gone and the call waiting on it never settled.
test("a Chrome that stops fails the waiting call instead of hanging", { timeout: 20000, skip: process.platform === "win32" }, async () => {
  const was = process.env.CHROME;
  process.env.CHROME = "/usr/bin/false";
  try { await assert.rejects(withChrome(({ send }) => send("Browser.getVersion")), /Chrome stopped/); }
  finally { if (was === undefined) delete process.env.CHROME; else process.env.CHROME = was; }
});
