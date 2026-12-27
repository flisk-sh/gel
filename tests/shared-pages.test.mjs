// ADR 0023: a Flisk site links the shared privacy, terms, about and contact pages and redirects its old addresses there.
import { test } from "node:test";
import assert from "node:assert/strict";
import { planShared, relink, withRedirects } from "../lib/shared-pages.mjs";
import { run } from "../house/flisk/privacy-page/index.mjs";

const BAR = '<script src="https://flisk.si/assets/bar.js"></script>';
const repo = (files) => [(f) => files[f] ?? null, Object.keys(files)];

test("only links to the site's own pages change", () => {
  assert.equal(relink('<a href="/privacy">P</a><a href=\'/terms/\'>T</a><a href="/about#x">A</a>'),
    '<a href="https://flisk.si/privacy/">P</a><a href=\'https://flisk.si/terms/\'>T</a><a href="https://flisk.si/about/#x">A</a>');
  for (const same of ['<a href="/privacy-tools">x</a>', '<a href="/contacts">x</a>', '<a href="https://example.com/privacy">x</a>', 'if (path === "/privacy") return p();']) assert.equal(relink(same), same);
});

test("a site gets links and redirects, and the page GEL wrote goes", () => {
  const files = {
    "wrangler.toml": 'name = "x"\n\n[assets]\ndirectory = "./public"\n',
    "public/index.html": `${BAR}<footer><a href="/privacy">Privacy</a></footer>`,
    "public/privacy/index.html": "<!doctype html>\n<!-- gel:privacy-page source=abc -->\n",
    "public/_redirects": "/terms /my-terms 302\n",
  };
  const out = planShared(...repo(files));
  const got = Object.fromEntries(out.files.map((f) => [f.path, f.content]));
  assert.equal(got["public/privacy/index.html"], null);
  assert.match(got["public/index.html"], /href="https:\/\/flisk\.si\/privacy\/"/);
  assert.match(got["public/_redirects"], /^\/terms \/my-terms 302\n/);
  assert.match(got["public/_redirects"], /\n\/privacy https:\/\/flisk\.si\/privacy\/ 301\n/);
  assert.doesNotMatch(got["public/_redirects"], /\n\/terms https/);
});

test("it changes nothing twice, and leaves others alone", () => {
  const once = withRedirects("");
  assert.equal(withRedirects(once), once);
  assert.ok(planShared(...repo({ "public/index.html": '<a href="/privacy">x</a>' })).skip);
  assert.ok(planShared(...repo({ CNAME: "flisk.si\n", "index.html": `${BAR}<a href="/privacy">x</a>` })).skip);
});

test("a guard's own source is not a page", () => {
  assert.ok(planShared(...repo({ "guards/x/index.mjs": `// ${BAR} <a href="/privacy">` })).skip);
});

test("linking the shared notice is having a privacy page", () => {
  const files = { "wrangler.toml": 'name = "x"\n', "src/index.js": 'const f = `<a href="https://flisk.si/privacy/">Privacy</a>`;' };
  assert.equal(run({ files: Object.keys(files), read: (f) => files[f] }).pass, true);
});
