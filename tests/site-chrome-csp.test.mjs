// flisk-sh/account#32: the fixer added a font source the bar does not need, and a test that reads the policy went red.
import { test } from "node:test";
import assert from "node:assert/strict";
import { openCsp, planChrome } from "../lib/site-chrome.mjs";

test("a font-src that already lets the typeface load is left as it is", () => {
  const out = openCsp("  Content-Security-Policy: default-src 'self'; font-src https://raw.githubusercontent.com\n");
  assert.match(out, /font-src https:\/\/raw\.githubusercontent\.com(;|$)/m);
});

test("a file that opted out keeps its policy while other pages get the bar", () => {
  const files = {
    "wrangler.toml": 'routes = [{ pattern = "os.flisk.si", custom_domain = true }]\n',
    "public/page.html": "<!doctype html><html><head><title>a</title></head><body><link href=https://flisk.si/assets/a.css></body></html>",
    "src/app.js": `// gel:no-site-chrome local app\nconst h = { "content-security-policy": "default-src 'self'; script-src 'self'" };`,
  };
  const out = planChrome((f) => files[f] ?? null, Object.keys(files), "flisk-sh/fliskos");
  assert.deepEqual(out.files.map((f) => f.path), ["public/page.html"]);
});
