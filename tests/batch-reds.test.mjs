// The first site-chrome batch: chat#1143 and host#198 were held for having no test, and jobs#113 opened an API's baseline policy.
import { test } from "node:test";
import assert from "node:assert/strict";
import { run } from "../guards/tests-with-change/index.mjs";
import { openCsp } from "../lib/site-chrome.mjs";

test("a gel/batch pull request is asked for a test only when it changes what a visitor gets", () => {
  const changes = [{ file: "src/index.js", status: "M" }];
  const batch = (changes, ...subjects) => run({ changes, ctx: { prHead: "gel/batch", subjects } }).pass;
  assert.equal(batch(changes, "chore(gel): bump pin to 6d959aa"), true);
  assert.equal(batch(changes, "chore(gel): bump pin to 6d959aa", "fix(site-chrome): add the shared Flisk header"), false);
  assert.equal(batch([...changes, { file: "test/site-chrome.test.js", status: "A" }], "fix(site-chrome): add the shared Flisk header"), true);
  assert.equal(run({ changes, ctx: { prHead: "claude/x" } }).pass, false);
});

test("a policy where nothing loads and nothing is listed is left as it is", () => {
  const same = `h.set("content-security-policy", "default-src 'none'; frame-ancestors 'self'; base-uri 'none'");`;
  assert.equal(openCsp(same), same);
});

import { planChrome } from "../lib/site-chrome.mjs";

// flisk-sh/ship#108 opened an SVG badge's policy; flisk-sh/pages#407 broke the test that holds seal.js and its CLI copy identical.
test("a picture's policy stays, and both copies of a bare file get the same reason", () => {
  const svg = `return new Response(s, { headers: { 'content-type': 'image/svg+xml', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'" } });`;
  assert.equal(openCsp(svg), svg);
  const files = { "public/a.js": "// https://flisk.sh/a.js", "bin/seal.js": "const p = 1;\n", "services/app/web/static/seal.js": "const p = 1;\n", "public/index.html": '<!doctype html><title>x</title><link href="https://flisk.si/assets/a.css">' };
  files["public/a.js"] = '<script src="https://flisk.sh/a.js"></script>';
  const got = Object.fromEntries(planChrome((f) => files[f] ?? null, Object.keys(files), "pages").files.map((f) => [f.path, f.content]));
  assert.equal(got["bin/seal.js"], got["services/app/web/static/seal.js"]);
  assert.match(got["bin/seal.js"], /gel:no-site-chrome/);
});
