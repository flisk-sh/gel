// videos.flisk.si, 2026-12-23: a scraper that ignores robots.txt walked watch page -> "More like this" -> 20 more watch pages.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { run, loopHref, builders, fromPage, anchors } from "../guards/crawl-loop/index.mjs";

const WORKER = { "wrangler.toml": 'name = "w"\nmain = "src/index.js"\n' };
const check = (files) => run({ files: Object.keys({ ...WORKER, ...files }), read: (f) => ({ ...WORKER, ...files })[f] ?? null });

test("crawl-loop has no node import", () => {
  const src = readFileSync(new URL("../guards/crawl-loop/index.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(src, /\bfrom\s+["']node:/);
  assert.doesNotMatch(src, /\brequire\(/);
});

test("the videos watch page: the search for the title is reported, on its line", () => {
  const page = 'const title = video.title;\nconst more = `/?q=${encodeURIComponent(q || title)}`;\nconst html = `<a class="btn" href="${esc(more)}">More like this</a>`;\n';
  const r = check({ "src/page.js": page });
  assert.equal(r.pass, false);
  assert.deepEqual(r.findings.map((f) => [f.file, f.line]), [["src/page.js", 3]]);
  assert.match(r.findings[0].message, /gel fix crawl-loop/);
});

test("a word from the page counts, the visitor's own search and a fixed word do not", () => {
  assert.equal(fromPage("encodeURIComponent(item.title)"), true);
  assert.equal(fromPage("esc(encodeURIComponent(q || title))"), true);
  assert.equal(fromPage("encodeURIComponent(q)"), false);
  assert.equal(fromPage("'Ljubljana'"), false);
});

test("a function that builds the address is judged by what it is called with", () => {
  const { fns, values } = builders("export const searchPath = ({ q, src, page } = {}) => {\n  const p = [];\n  if (q) p.push(`q=${encodeURIComponent(q)}`);\n  return p.length ? `/?${p.join('&')}` : '/';\n};\n");
  assert.deepEqual([...fns], ["searchPath"]);
  assert.equal(values.size, 0);
  assert.equal(loopHref("${esc(searchPath({ q: r.title }))}", { fns }), "searchPath");
  assert.equal(loopHref("${esc(searchPath({ q, src, dur: k }))}", { fns }), null);
  assert.equal(loopHref("${esc(searchPath({ ...f, page: page + 1 }))}", { fns }), null);
  assert.equal(loopHref("${esc(topicPath(t))}", { fns }), null);
});

test("an address on another host, glued to a base or read with fetch is not this site's search", () => {
  assert.equal(builders("const chatLink = (chat, q) => `${chat}/?mode=search&q=${encodeURIComponent(q)}`;").fns.size, 0);
  assert.equal(builders("const chatLink=q=>C.chat+'/?mode=search'+(q?'&q='+encodeURIComponent(q):'');").fns.size, 0);
  assert.equal(builders("const r = await fetch('/api/places?q='+encodeURIComponent(q));").values.size, 0);
  assert.equal(loopHref("https://maps.flisk.si/?q=${encodeURIComponent(title)}"), null);
  assert.equal(loopHref("//maps.flisk.si/?q=${encodeURIComponent(title)}"), null);
});

test("a > inside ${ } does not end the tag", () => {
  const [a] = anchors('`<a class="pill${n > 1 ? " on" : ""}" href="/?q=${encodeURIComponent(t)}">x</a>`');
  assert.match(a.attrs, /href="\/\?q=\$\{encodeURIComponent\(t\)\}"$/);
});

test("the opt-out is read on the line of the link or the one above, and a files-only site is not checked", () => {
  const link = '`<a href="/?q=${encodeURIComponent(t)}">x</a>`';
  assert.equal(check({ "src/a.js": `const a = ${link};\n` }).pass, false);
  assert.equal(check({ "src/a.js": `// gel:crawl-loop-ok twelve fixed topics\nconst a = ${link};\n` }).pass, true);
  assert.equal(check({ "src/a.js": `const a = ${link}; // gel:crawl-loop-ok fixed\n` }).pass, true);
  assert.equal(check({ "src/a.js": `// gel:crawl-loop-ok far above\n\nconst a = ${link};\n` }).pass, false);
  assert.equal(run({ files: ["wrangler.toml", "src/a.js"], read: (f) => (f === "wrangler.toml" ? 'name = "s"\n[assets]\ndirectory = "./public"\n' : `const a = ${link};\n`) }).pass, true);
  assert.equal(check({ "test/a.test.js": `const a = ${link};\n` }).pass, true);
});
