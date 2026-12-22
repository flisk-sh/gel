// PRIVACY.md is served at /privacy as a static page (ADR 0022): the page, the wrangler assets folder, the footer link, and the guard's finding.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mdToHtml, privacyHtml, assetsOf, planServe, withFooterLinks, SERVED_MARKER } from "../lib/privacy-served.mjs";
import producer from "../lib/batch/privacy-served.mjs";
import { run, collectFacts } from "../guards/privacy-page/index.mjs";
import { render } from "../lib/fix-privacy-page.mjs";

const MD = "# Privacy\n\n<!-- gel:privacy facts=abcdef01 -->\n\nWhat is stored:\n\n- `users`: id, email\n- **Cookie** `sid`\n\n| a | b |\n| - | - |\n| 1 | <script>x</script> |\n\nSee [terms](https://flisk.si/terms/) and https://github.com/flisk-sh/x/issues.\n";
const repo = (files) => ({ read: (f) => files[f] ?? null, list: Object.keys(files) });
const plan = (files) => planServe(repo(files).read, repo(files).list);

test("markdown becomes escaped html: lists, bold, code, links, tables, no raw tags", () => {
  const h = mdToHtml(MD);
  for (const s of ["<h1>Privacy</h1>", "<li><code>users</code>: id, email</li>", "<strong>Cookie</strong>", '<a href="https://flisk.si/terms/">terms</a>', "<table>", "&lt;script&gt;x&lt;/script&gt;", '<a href="https://github.com/flisk-sh/x/issues">https://github.com/flisk-sh/x/issues</a>']) assert.ok(h.includes(s), s);
  assert.ok(!h.includes("<script>") && !h.includes("gel:privacy"));
});

test("a javascript: link is not a link", () => assert.ok(!mdToHtml("[x](javascript:alert(1))").includes("<a ")));

test("the page has no script and no outside font, style or script", () => {
  const p = privacyHtml(MD);
  assert.ok(SERVED_MARKER.test(p));
  assert.ok(!/<script|<link|@import|url\(/i.test(p));
  assert.ok(p.includes('href="https://flisk.si/terms/"') && p.includes('href="/privacy"'));
});

test("assets are read from wrangler.toml", () => {
  assert.deepEqual(assetsOf('name = "x"\n[assets]\ndirectory = "./public"\n'), { has: true, dir: "public", workerFirst: false });
  assert.equal(assetsOf('name = "x"\n[assets]\ndirectory = "./w"\nrun_worker_first = true\n').workerFirst, true);
  assert.equal(assetsOf('name = "x"\n').has, false);
});

test("a Worker without assets gets the page, the assets block above the first table, and no change to the top-level keys", () => {
  const r = plan({ "PRIVACY.md": MD, "wrangler.toml": 'name = "x"\nmain = "src/index.js"\n\n[vars]\nA = "1"\n' });
  const toml = r.files.find((f) => f.path === "wrangler.toml").content;
  assert.match(toml, /main = "src\/index.js"\n\n# Static files[^\n]*\n\[assets\]\ndirectory = "\.\/public"\n\n\[vars\]/);
  assert.ok(r.files.some((f) => f.path === "public/privacy/index.html"));
});

test("an existing assets folder is used; a second run changes nothing", () => {
  const files = { "PRIVACY.md": MD, "wrangler.toml": 'name = "x"\n[assets]\ndirectory = "./web"\n' };
  const r = plan(files);
  assert.deepEqual(r.files.map((f) => f.path), ["web/privacy/index.html"]);
  const again = plan({ ...files, "web/privacy/index.html": r.files[0].content });
  assert.equal(again.skip, "already served and linked");
});

test("a page a person wrote, a Worker-first config and a JSON config without assets are left alone", () => {
  assert.match(plan({ "PRIVACY.md": MD, "wrangler.toml": '[assets]\ndirectory = "./p"\n', "p/privacy/index.html": "<h1>mine</h1>" }).skip, /written by a person/);
  assert.match(plan({ "PRIVACY.md": MD, "wrangler.toml": '[assets]\ndirectory = "./p"\nrun_worker_first = true\n' }).skip, /run_worker_first/);
  assert.match(plan({ "PRIVACY.md": MD, "wrangler.jsonc": '{ "name": "x" }' }).skip, /only edits wrangler.toml/);
  assert.match(plan({ "wrangler.toml": 'name = "x"' }).skip, /no PRIVACY.md/);
});

test("the footer link goes into one html footer, into a template literal, and nowhere unsafe", () => {
  assert.equal(withFooterLinks("<body><footer>© x</footer></body>", { html: true }), '<body><footer>© x<p><a href="/privacy">Privacy</a> · <a href="https://flisk.si/terms/">Terms</a></p></footer></body>');
  assert.ok(withFooterLinks("const page = `\n<footer>© x</footer>\n`;", { html: false }));
  assert.equal(withFooterLinks('const f = "<footer>x</footer>";', { html: false }), null); // a double-quoted string: not safe
  assert.equal(withFooterLinks('<footer><a href="/privacy">p</a></footer>', { html: true }), null);
  assert.equal(withFooterLinks("<footer>a</footer><footer>b</footer>", { html: true }), null);
});

test("the plan links the one footer it finds and says so when there is none", () => {
  const withF = plan({ "PRIVACY.md": MD, "wrangler.toml": '[assets]\ndirectory = "./public"\n', "public/index.html": "<footer>x</footer>" });
  assert.ok(withF.files.some((f) => f.path === "public/index.html" && f.content.includes('href="/privacy"')));
  const none = plan({ "PRIVACY.md": MD, "wrangler.toml": '[assets]\ndirectory = "./public"\n', "src/index.js": "export default {}" });
  assert.ok(none.notes.some((n) => /no footer found/.test(n)));
});

test("the producer skips private repos and repos that do not run GEL, and plans the rest", () => {
  const files = { "PRIVACY.md": MD, "wrangler.toml": 'name = "x"\n', ".github/workflows/gel.yml": "x" };
  const ctx = (over) => ({ read: (f) => files[f] ?? null, tree: () => ({ tree: Object.keys(files).map((path) => ({ path, type: "blob" })) }), isPrivate: false, ...over });
  assert.match(producer.plan(ctx({ isPrivate: true })).skip, /private/);
  assert.match(producer.plan(ctx({ read: (f) => (f === ".github/workflows/gel.yml" ? null : files[f] ?? null) })).skip, /does not run GEL/);
  const out = producer.plan(ctx());
  assert.deepEqual(out.files.map((f) => f.path).sort(), ["public/privacy/index.html", "wrangler.toml"]);
  assert.match(out.body, /flisk\.si\/terms/);
});

test("the guard reports a PRIVACY.md that nothing serves, and passes once the page or a route exists", () => {
  const base = { "wrangler.toml": "name = \"x\"\n", "src/index.js": "export default {}", "PRIVACY.md": "" };
  base["PRIVACY.md"] = render(collectFacts(Object.keys(base), (f) => base[f] ?? ""), { repo: "o/r", date: "2026-12-22" });
  const person = { ...base, "PRIVACY.md": "# Privacy\n\nWritten by a person.\n" };
  const go = (files) => run({ files: Object.keys(files), read: (f) => files[f] ?? null });
  const r = go(base);
  assert.equal(r.pass, false);
  assert.match(r.findings[0].message, /not served at \/privacy/);
  assert.equal(go(person).pass, true); // a page a person wrote is never judged
  assert.equal(go({ ...base, "public/privacy/index.html": "x" }).pass, true);
  assert.equal(go({ ...base, "src/index.js": "if (path === '/privacy') return page();" }).pass, true);
});

test("hostile markdown stays cheap", () => {
  const t = Date.now();
  mdToHtml("[".repeat(100_000) + "`".repeat(100_000) + "*".repeat(100_000) + "\n" + "- ".repeat(50_000) + "\n" + "|".repeat(100_000) + "\nhttps://" + "a".repeat(200_000));
  assert.ok(Date.now() - t < 2000, `${Date.now() - t} ms`);
});

test("a privacy page is not written into a build output folder", () => {
  const files = { "PRIVACY.md": MD, "wrangler.toml": 'name = "x"\n[assets]\ndirectory = "dist"\n', ".gitignore": "dist\n", "package.json": '{"scripts":{"build":"vite build"}}' };
  assert.ok(plan(files).files.some((f) => f.path === "public/privacy/index.html"));
  assert.match(plan({ ...files, "package.json": "{}" }).skip, /made by the build/);
});
