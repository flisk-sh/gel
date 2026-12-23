import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { toButtons, fixCrawlLoop, loopTests, HELPER } from "../lib/fix-crawl-loop.mjs";
import { run } from "../guards/crawl-loop/index.mjs";
import { FIXERS, outsideOf, PR_FIXERS } from "../lib/fixers.mjs";
import { CONFIG_FIXERS } from "../lib/fix-config.mjs";

const PAGE = 'const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;");\nexport function watchPage(title, q) {\n  const more = `/?q=${encodeURIComponent(q || title)}`;\n  return `<h1>${esc(title)}</h1><a class="btn" href="${esc(more)}" rel="nofollow">More like <b>this</b></a><a href="/">Home</a>`;\n}\n';

test("the link becomes a form button with the same address, and other links stay", async () => {
  const out = toButtons(PAGE);
  assert.equal(out.fixed, 1);
  assert.deepEqual(out.unresolved, []);
  assert.ok(out.text.includes('${gelGo(esc(more), `class="btn"`)}More like <b>this</b></span></button></form><a href="/">Home</a>'));
  assert.ok(out.text.endsWith(HELPER));
  assert.equal(toButtons(out.text).fixed, 0, "a second run changes nothing");
  // the page still renders, and a click sends the same query
  const dir = mkdtempSync(join(tmpdir(), "gel-loop-"));
  writeFileSync(join(dir, "page.mjs"), out.text);
  const html = (await import(join(dir, "page.mjs"))).watchPage('Tom & "Jerry" <1>', "");
  assert.ok(html.includes('<form action="/" method="get" style="display:contents"><input type="hidden" name="q" value="Tom &#38; &#34;Jerry&#34; &#60;1&#62;"><button type="submit" style="all:unset;cursor:pointer;outline:revert"><span class="btn">More like <b>this</b></span></button></form>'));
  assert.doesNotMatch(html, /href="\/\?/);
});

test("an address written in place keeps every part of its query", async () => {
  const src = 'export const card = (item, lang) => `<a href="/search?q=${encodeURIComponent(item.name)}&lang=${lang}#top">${item.name}</a>`;\n';
  const out = toButtons(src);
  assert.equal(out.fixed, 1);
  const dir = mkdtempSync(join(tmpdir(), "gel-loop-"));
  writeFileSync(join(dir, "card.mjs"), out.text);
  const html = (await import(join(dir, "card.mjs"))).card({ name: "a b" }, "sl");
  assert.ok(html.startsWith('<form action="/search" method="get" style="display:contents"><input type="hidden" name="q" value="a b"><input type="hidden" name="lang" value="sl"><button'));
  assert.ok(html.endsWith("<span>a b</span></button></form>"));
});

test("a link whose end is not found is left for a person", () => {
  const out = toButtons('const a = (t) => `<a href="/?q=${encodeURIComponent(t)}">` + t + "</b>";\n');
  assert.equal(out.fixed, 0);
  assert.equal(out.unresolved.length, 1);
});

test("on a checkout: the guard passes after the fix, and the change brings its test in the repository's runner", () => {
  const root = mkdtempSync(join(tmpdir(), "gel-loop-"));
  for (const d of ["src", "test"]) mkdirSync(join(root, d));
  const files = { "wrangler.toml": 'name = "w"\nmain = "src/index.js"\n', "src/page.js": PAGE, "test/page.test.js": 'import { test, expect } from "bun:test";\n' };
  for (const [f, t] of Object.entries(files)) writeFileSync(join(root, f), t);
  const tree = Object.keys(files);
  const read = (f) => { try { return readFileSync(join(root, f), "utf8"); } catch { return null; } };
  const before = run({ files: tree, read });
  assert.equal(before.findings.length, 1);
  const res = fixCrawlLoop(root, before.findings, tree);
  assert.deepEqual(res.files, ["src/page.js", "test/crawl-loop.test.js"]);
  assert.equal(res.fixed, 1);
  assert.equal(run({ files: [...tree, "test/crawl-loop.test.js"], read }).pass, true);
  const t = read("test/crawl-loop.test.js");
  assert.match(t, /^\/\/ Written by GEL \(flisk-sh\/gel ADR 0041\)/);
  assert.match(t, /from "bun:test"/);
  assert.match(t, /const PAGES = \["\.\.\/src\/page\.js"\];/);
});

test("a test of that name a person wrote is left alone, and node:test gets assert", () => {
  const tree = ["src/page.ts", "tests/a.test.ts", "tests/crawl-loop.test.ts"];
  const mine = { "tests/a.test.ts": 'import { test } from "node:test";\n', "tests/crawl-loop.test.ts": "// mine\n" };
  assert.deepEqual(loopTests(["src/page.ts"], tree, (f) => mine[f] ?? null), []);
  const [t] = loopTests(["src/page.ts"], tree.slice(0, 2), (f) => (f === "tests/a.test.ts" ? mine[f] : null));
  assert.equal(t.path, "tests/crawl-loop.test.ts");
  assert.match(t.content, /assert\.deepEqual\(/);
  assert.match(t.content, /const PAGES: string\[\] = \["\.\.\/src\/page\.ts"\];/);
});

test("the fixer may touch page sources and its own test, merges on green, and stays out of pull requests", () => {
  assert.equal(CONFIG_FIXERS["crawl-loop"], fixCrawlLoop);
  assert.deepEqual(outsideOf("crawl-loop", ["src/page.js", "test/crawl-loop.test.js", "test/page.test.js", "wrangler.toml", "README.md"]), ["test/page.test.js", "wrangler.toml", "README.md"]);
  assert.equal(FIXERS["crawl-loop"].autoMerge, true);
  assert.equal(PR_FIXERS.includes("crawl-loop"), false);
});
