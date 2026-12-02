import { test } from "node:test";
import assert from "node:assert/strict";
import { run } from "../guards/crawl-trap/index.mjs";

const check = (files, cfg = {}) => run({ cfg, files: Object.keys(files), read: (f) => files[f] ?? null });
const WIKI = "const u = (lang) => `https://${lang}.wikipedia.org/w/api.php`;\n";

test("robots served as a source string with Allow: /wiki/ is a trap, on the line of the string", () => {
  const r = check({ "wrangler.toml": "name='x'\n", "src/index.js": "// robots\nreturn new Response('User-agent: *\\nAllow: /$\\nAllow: /wiki/\\n');\n", "src/wiki.js": WIKI });
  assert.equal(r.pass, false);
  assert.equal(r.findings.length, 1);
  assert.equal(r.findings[0].file, "src/index.js");
  assert.equal(r.findings[0].line, 2);
  assert.match(r.findings[0].message, /\/wiki\/.*\*\.wikipedia\.org/);
});

test("Allow: / and Allow: /$ only open the home", () => {
  assert.equal(check({ "wrangler.toml": "", "public/robots.txt": "User-agent: *\nAllow: /\nAllow: /$\n", "src/wiki.js": WIKI }).pass, true);
});

test("an upstream URL that only appears in a comment does not count", () => {
  assert.equal(check({ "wrangler.toml": "", "public/robots.txt": "User-agent: *\nAllow: /wiki/\n", "src/a.js": "// fetch(`https://${lang}.wikipedia.org/`)\nexport {}\n" }).pass, true);
});

test("tests and scripts are not the Worker", () => {
  assert.equal(check({ "wrangler.toml": "", "public/robots.txt": "User-agent: *\nAllow: /wiki/\n", "test/wiki.test.js": WIKI, "scripts/dev.js": WIKI }).pass, true);
});

test("a fixed URL with no ${} is one page, not a corpus", () => {
  assert.equal(check({ "wrangler.toml": "", "public/robots.txt": "User-agent: *\nAllow: /feed/\n", "src/a.js": "fetch(`https://api.example.com/feed.json`)\n" }).pass, true);
});

test("an archived repo is not checked", () => {
  assert.equal(check({ "wrangler.toml": "", "public/robots.txt": "User-agent: *\nAllow: /wiki/\n", "src/wiki.js": WIKI }, { status: "archived" }).pass, true);
});

test("Allow: /ja/$ ends the match: it opens that page only, in a source string and a robots.txt", () => {
  const src = { "wrangler.toml": "", "src/a.js": "new Response('User-agent: *\\nAllow: /$\\nAllow: /ja/$\\nAllow: /de/$\\n');\n", "src/w.js": WIKI };
  assert.equal(check(src).pass, true);
  assert.equal(check({ "wrangler.toml": "", "public/robots.txt": "User-agent: *\nAllow: /ja/$\n", "src/w.js": WIKI }).pass, true);
});

test("Allow: /wiki/ without a $ is still a prefix, even next to Allow: /ja/$", () => {
  const r = check({ "wrangler.toml": "", "src/a.js": "new Response('User-agent: *\\nAllow: /ja/$\\nAllow: /wiki/\\n');\n", "src/w.js": WIKI });
  assert.equal(r.pass, false);
  assert.equal(r.findings.length, 1);
  assert.match(r.findings[0].message, /\/wiki\//);
});
