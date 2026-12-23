// flisk-sh/chat#1143 and flisk-cli#1225: a reviewer requested changes because the shared header came without a test, and because
// GEL let scripts into the policy of a page that has none (ADR 0037).
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { noScripts, planChrome } from "../lib/site-chrome.mjs";
import { nearestTest } from "../lib/site-chrome-test.mjs";
import { run as testsWithChange } from "../guards/tests-with-change/index.mjs";

const LINK = '<link href="https://flisk.si/assets/a.css">';
const plan = (files, repo = "chat") => {
  const out = planChrome((f) => files[f] ?? null, Object.keys(files), repo);
  return { ...out, got: Object.fromEntries((out.files ?? []).map((f) => [f.path, f.content])) };
};
const NODE = 'import { test } from "node:test";\n', BUN = "import { expect, test } from 'bun:test';\n";
const site = (sample, name = "test/a.test.js") => ({
  "public/index.html": `<!doctype html><title>x</title>${LINK}`,
  "src/page.js": "export const PAGE = `<!doctype html><title>x</title><p>x`;\n",
  "src/shop.js": "export const SHOP = `<!doctype html><title>shop</title>`;\n",
  [name]: sample,
});

test("pages in code bring a test in the repository's own runner, and the guard is satisfied", () => {
  const { got, files } = plan(site(BUN));
  assert.match(got["test/site-chrome.test.js"], /from "bun:test"/);
  assert.match(got["test/site-chrome.test.js"], /const BARE = \["\.\.\/src\/shop\.js"\];/);
  const changes = files.map((f) => ({ file: f.path, status: "M" }));
  assert.equal(testsWithChange({ changes, ctx: { prHead: "gel/batch", subjects: ["fix(site-chrome): add the shared Flisk header"] } }).pass, true);
  assert.match(plan(site(BUN, "test/a.test.ts")).got["test/site-chrome.test.ts"], /const BARE: string\[\] =/);
});

test("the test it writes passes on the change and fails without it", () => {
  const before = site(NODE), { got } = plan(before);
  const dir = mkdtempSync(join(tmpdir(), "gel-chrome-"));
  const put = (files) => { for (const [p, c] of Object.entries(files)) { mkdirSync(dirname(join(dir, p)), { recursive: true }); writeFileSync(join(dir, p), c); } };
  // a test process inside a test run reports to its parent instead of failing, unless this is unset
  const env = { ...process.env }; delete env.NODE_TEST_CONTEXT;
  const run = () => { try { execFileSync(process.execPath, ["--test", join(dir, "test/site-chrome.test.mjs")], { env, stdio: "pipe" }); return "pass"; } catch { return "fail"; } };
  try {
    put({ ...before, ...got, "test/site-chrome.test.mjs": got["test/site-chrome.test.js"] });
    assert.equal(run(), "pass");
    put({ "src/page.js": before["src/page.js"] });
    assert.equal(run(), "fail", "a page lost the header");
    put({ "src/page.js": got["src/page.js"], "src/shop.js": got["src/page.js"] });
    assert.equal(run(), "fail", "a visitor's page got it");
    put({ "src/shop.js": got["src/shop.js"], "src/page.js": got["src/page.js"].replace("<p>", '<script src="https://flisk.si/assets/bar.js"></script><p>') });
    assert.equal(run(), "fail", "a page loads it twice");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("a later run keeps the pages the file already lists and never writes over a test of the same name", () => {
  const first = { ...site(BUN), ...plan(site(BUN)).got };
  const later = plan({ ...first, "src/new.js": "export const NEW = `<!doctype html><title>new</title>`;\n" }).got["test/site-chrome.test.js"];
  assert.match(later, /WITH_BAR = \["\.\.\/public\/index\.html","\.\.\/src\/new\.js","\.\.\/src\/page\.js"\]/);
  const own = plan({ ...site(BUN), "test/site-chrome.test.js": BUN }).got;
  assert.equal(own["test/site-chrome.test.js"], undefined);
  assert.ok(own["test/site-chrome-pages.test.js"]);
});

test("the nearest test decides, and a repository without one is told so", () => {
  const files = { "a/test/x.test.js": BUN, "b/test/y.test.ts": 'import { test } from "vitest";\n', "b/test/z.test.js": "const t = require('tap');\n" };
  assert.deepEqual(nearestTest("b/src/p.ts", Object.keys(files), (f) => files[f]), { dir: "b/test", ext: ".test.ts", runner: "vitest" });
  const both = { "scripts/x.test.mjs": NODE, "test/deep/y.test.js": BUN };
  assert.equal(nearestTest("src/p.js", Object.keys(both), (f) => both[f]).dir, "test/deep", "a test folder before scripts/");
  const { "test/a.test.js": _, ...bare } = site(BUN);
  const out = plan(bare);
  assert.ok(out.files.every((f) => !/\.test\./.test(f.path)));
  assert.match(out.notes.join("\n"), /src\/page\.js.*: no test, because/);
});

test("a policy that lets no script run stays closed beside one that does, and is still opened when it is the only one", () => {
  const closed = `"default-src 'none'; style-src 'unsafe-inline'; img-src data:"`;
  const open = "`default-src 'none'; script-src 'self' ${CDN}; img-src 'self'`";
  const index = `const A = ${open};\nreturn html(missing, 404, { 'content-security-policy': ${closed} });\n`;
  const kept = plan({ ...site(BUN), "src/index.js": index });
  assert.equal(kept.got["src/index.js"], undefined);
  assert.match(kept.notes.join("\n"), /src\/index\.js:2: this Content-Security-Policy lets no script run and stays closed/);
  const only = plan({ ...site(BUN), "src/index.js": `const A = ${closed};\n` });
  assert.match(only.got["src/index.js"], /script-src https:\/\/flisk\.si/);
  assert.equal(noScripts("default-src 'self'; script-src 'none'"), true);
  assert.equal(noScripts("default-src \\'none\\'; script-src \\'self\\'"), false);
});

// flisk-sh/gel#585 review: a policy with no script-src runs what default-src lets it
test("a policy that runs scripts through default-src keeps a script-free one closed", () => {
  const open = `export const A = "default-src 'self'; img-src data:";\n`;
  const closed = `export const B = "default-src 'none'; style-src 'unsafe-inline'";`;
  const { got, notes } = plan({ ...site(BUN), "src/index.js": `${open}${closed}\n` });
  assert.equal(got["src/index.js"].split("\n")[1], closed);
  assert.ok(notes.some((n) => n.startsWith("src/index.js:2: ")));
});
