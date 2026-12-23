// flisk-sh/account#32: the fixer added a font source the bar does not need, and a test that reads the policy went red.
import { test } from "node:test";
import assert from "node:assert/strict";
import { openCsp } from "../lib/site-chrome.mjs";

test("a font-src that already lets the typeface load is left as it is", () => {
  const out = openCsp("  Content-Security-Policy: default-src 'self'; font-src https://raw.githubusercontent.com\n");
  assert.match(out, /font-src https:\/\/raw\.githubusercontent\.com(;|$)/m);
});
