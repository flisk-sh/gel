import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { run as debug } from "../guards/debug-statements/index.mjs";
import { run as env } from "../guards/env-example-parity/index.mjs";
import { run as seo, missing } from "../guards/seo-meta/index.mjs";
import { run as site } from "../guards/site-files/index.mjs";
import { run as legal } from "../guards/legal-pages/index.mjs";

const NAMES = ["debug-statements", "env-example-parity", "seo-meta", "site-files", "legal-pages"];
const check = (fn, files, cfg = {}) => fn({ files: Object.keys(files), read: (f) => files[f] ?? null, cfg });

test("the preflight guards have no node import", () => {
  for (const n of NAMES) {
    const src = readFileSync(new URL(`../guards/${n}/index.mjs`, import.meta.url), "utf8");
    assert.doesNotMatch(src, /\bfrom\s+["']node:/, n);
    assert.doesNotMatch(src, /\brequire\(/, n);
  }
});

test("debug-statements: names the line and the kind", () => {
  const r = check(debug, { "public/a.js": "const a = 1;\nconsole.log(a);\n" });
  assert.equal(r.pass, false);
  assert.equal(r.findings[0].line, 2);
  assert.match(r.findings[0].message, /console\.log/);
});

test("debug-statements: src/ is not assumed to be browser code", () => {
  assert.equal(check(debug, { "cli/src/run.ts": "console.log('x');\n" }).pass, true);
});

test("debug-statements: a CLI file outside browser source may print", () => {
  assert.equal(check(debug, { "lib/cli.mjs": "console.log('x');\n" }).pass, true);
});

test("debug-statements: debugger is flagged everywhere outside tests", () => {
  assert.equal(check(debug, { "lib/cli.mjs": "debugger;\n" }).pass, false);
  assert.equal(check(debug, { "tests/a.test.mjs": "debugger;\n" }).pass, true);
});

test("env-example-parity: reports each missing variable once", () => {
  const r = check(env, { ".env.example": "A=1\n", "src/a.ts": "process.env.B;\n", "src/b.ts": "process.env.B;\nprocess.env.C;\n" });
  assert.equal(r.findings.length, 2);
});

test("env-example-parity: a commented-out example entry still counts as listed", () => {
  assert.equal(check(env, { ".env.example": "# B=\n", "src/a.ts": "process.env.B;\n" }).pass, true);
});

test("env-example-parity: ignore list in config", () => {
  const files = { ".env.example": "A=1\n", "src/a.ts": "process.env.B;\n" };
  assert.equal(check(env, files, { env_example_parity: { ignore: ["B"] } }).pass, true);
});

test("seo-meta: lists everything missing on one page", () => {
  assert.deepEqual(missing("<html><head></head></html>"), ["title", "description", "lang", "viewport", "canonical", "og:title", "og:description", "og:image", "twitter:card"]);
});

test("seo-meta: no html files passes", () => {
  assert.equal(check(seo, { "README.md": "x" }).pass, true);
});

test("site-files: skip list in config", () => {
  const files = { "index.html": '<html><link rel="icon" href="/f.svg"></html>', "robots.txt": "Sitemap: https://a/s.xml", "404.html": "x" };
  assert.equal(check(site, files).pass, false);
  assert.equal(check(site, files, { site_files: { skip: ["llms.txt"] } }).pass, true);
});

test("legal-pages: the required list can shrink to privacy", () => {
  const files = { "index.html": "<html></html>", "privacy.html": "x" };
  assert.equal(check(legal, files).pass, false);
  assert.equal(check(legal, files, { legal_pages: { require: ["privacy"] } }).pass, true);
});

test("legal-pages: a contact address is required by default, and a mailto: link counts", () => {
  const page = (footer) => ({ "public/index.html": `<html><body><footer>${footer}</footer></body></html>` });
  const none = check(legal, page('<a href="/privacy">Privacy</a> <a href="/terms">Terms</a>'));
  assert.equal(none.pass, false);
  assert.match(none.findings.map((f) => f.message).join("\n"), /no contact address/);
  assert.equal(check(legal, page('<a href="/privacy">P</a> <a href="/terms">T</a> <a href="mailto:hi@acme.test">hi@acme.test</a>')).pass, true);
  assert.equal(check(legal, page('<a href="/privacy">P</a> <a href="/terms">T</a> <a href="/contact/">Contact</a>')).pass, true);
});

test("legal-pages: reads a Jekyll index.html through its include and layout", () => {
  const links = '<a href="mailto:hi@acme.test">hi</a> <a href="/privacy/">P</a> <a href="/terms/">T</a>';
  assert.equal(check(legal, { "index.html": "---\n---\n{% include home.html %}\n", "_includes/home.html": `<footer>${links}</footer>` }).pass, true);
  assert.equal(check(legal, {
    "index.html": "---\nlayout: base\n---\n<p>Home</p>\n",
    "_layouts/base.html": "<body>{{ content }}{% include foot.html %}</body>",
    "_includes/foot.html": `<footer>${links}</footer>`,
  }).pass, true);
  assert.equal(check(legal, { "index.html": "---\n---\n{% include home.html %}\n", "_includes/home.html": "<footer></footer>" }).pass, false);
});
