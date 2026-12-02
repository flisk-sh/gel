import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { disallowLine, fixCrawlTrap, prefixOf } from "../lib/fix-crawl-trap.mjs";
import { run } from "../guards/crawl-trap/index.mjs";

const WIKI = "const u = (lang) => `https://${lang}.wikipedia.org/w/api.php`;\n";
const repo = (files) => {
  const root = mkdtempSync(join(tmpdir(), "gel-ct-"));
  for (const [f, t] of Object.entries(files)) { mkdirSync(join(root, f, ".."), { recursive: true }); writeFileSync(join(root, f), t); }
  return root;
};
const scan = (root, names) => run({ cfg: {}, files: names, read: (f) => readFileSync(join(root, f), "utf8") });

test("the prefix comes out of the finding's message", () => {
  assert.equal(prefixOf("robots.txt lets crawlers into /wiki/, and this Worker builds pages from *.wikipedia.org"), "/wiki/");
  assert.equal(prefixOf("something else"), null);
});

test("Allow becomes Disallow for exactly that prefix, in a text file and in a source string", () => {
  assert.equal(disallowLine("Allow: /wiki/", "/wiki/"), "Disallow: /wiki/");
  assert.equal(disallowLine("allow: /wiki/", "/wiki/"), "disallow: /wiki/");
  assert.equal(disallowLine("return new Response('User-agent: *\\nAllow: /$\\nAllow: /wiki/\\nDisallow: /api/\\n')", "/wiki/"), "return new Response('User-agent: *\\nAllow: /$\\nDisallow: /wiki/\\nDisallow: /api/\\n')");
});

test("an Allow of another prefix, a Disallow, and the home are left alone", () => {
  assert.equal(disallowLine("Allow: /wikipedia/", "/wiki/"), null);
  assert.equal(disallowLine("Disallow: /wiki/", "/wiki/"), null);
  assert.equal(disallowLine("Allow: /$", "/wiki/"), null);
});

test("fixes the real shape: robots served from a Worker source, then the guard passes", () => {
  const src = "// robots\nexport const robots = 'User-agent: *\\nAllow: /$\\nAllow: /wiki/\\nDisallow: /api/\\n';\n";
  const root = repo({ "wrangler.toml": "name='x'\n", "src/index.js": src, "src/wiki.js": WIKI });
  const before = scan(root, ["wrangler.toml", "src/index.js", "src/wiki.js"]);
  assert.equal(before.pass, false);
  const res = fixCrawlTrap(root, before.findings);
  assert.deepEqual(res.files, ["src/index.js"]);
  assert.equal(res.fixed, 1);
  assert.equal(res.unresolved.length, 0);
  assert.equal(scan(root, ["wrangler.toml", "src/index.js", "src/wiki.js"]).pass, true);
  assert.match(readFileSync(join(root, "src/index.js"), "utf8"), /Allow: \/\$\\nDisallow: \/wiki\//);
});

test("fixes a committed robots.txt, two prefixes at once", () => {
  const root = repo({ "wrangler.toml": "", "public/robots.txt": "User-agent: *\nAllow: /wiki/\nAllow: /item/\nAllow: /$\n", "src/a.js": WIKI });
  const files = ["wrangler.toml", "public/robots.txt", "src/a.js"];
  const res = fixCrawlTrap(root, scan(root, files).findings);
  assert.equal(res.fixed, 2);
  assert.equal(readFileSync(join(root, "public/robots.txt"), "utf8"), "User-agent: *\nDisallow: /wiki/\nDisallow: /item/\nAllow: /$\n");
  assert.equal(scan(root, files).pass, true);
});

test("an Allow it cannot find is reported, not guessed", () => {
  const root = repo({ "src/index.js": "export const x = 1;\n" });
  const res = fixCrawlTrap(root, [{ file: "src/index.js", line: 1, message: "robots.txt lets crawlers into /wiki/, and this Worker" }]);
  assert.equal(res.fixed, 0);
  assert.equal(res.files.length, 0);
  assert.equal(res.unresolved.length, 1);
});
