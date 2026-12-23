// flisk-sh/fliskos#264: the producer widened the policy of an opted-out local app whose page holds a control token.
import { test } from "node:test";
import assert from "node:assert/strict";
import { planChrome } from "../lib/site-chrome.mjs";

test("a file that opted out keeps its policy while other pages get the bar", () => {
  const files = {
    "public/page.html": "<!doctype html><html><head><title>a</title></head><body><link href=https://flisk.si/assets/a.css></body></html>",
    "src/app.js": `// gel:no-site-chrome local app\nconst h = { "content-security-policy": "default-src 'self'; script-src 'self'" };`,
  };
  const out = planChrome((f) => files[f] ?? null, Object.keys(files), "flisk-sh/fliskos");
  assert.deepEqual(out.files.map((f) => f.path), ["public/page.html"]);
});
