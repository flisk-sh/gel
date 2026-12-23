// flisk-sh/login#94 put the header on the sign-in error page only: the head is a shared string with no title of its own.
import { test } from "node:test";
import assert from "node:assert/strict";
import { addChrome } from "../lib/site-chrome.mjs";

test("the tags go into the shared head, not after a later page's title", () => {
  const code = 'const PAGE = `<!doctype html><meta charset="utf-8"><style>a{}</style>`;\nconst fail = `${PAGE}<title>failed</title><p>x`;';
  const [head, fail] = addChrome("a.js", code).split("\n");
  assert.match(head, /bar\.js/);
  assert.doesNotMatch(fail, /bar\.js/);
});
