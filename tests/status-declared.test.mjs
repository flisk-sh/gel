import { test } from "node:test";
import assert from "node:assert/strict";
import { run } from "../guards/status-declared/index.mjs";

const cfg = (status) => ({ status, owner: "@acme/core" });
const check = (status, files) => run({ cfg: cfg(status), files: Object.keys(files), read: (f) => files[f] ?? null });

test("an active repo whose README says beta is flagged at that line", () => {
  const r = check("active", { "README.md": "# x\n\nNow in open beta.\n" });
  assert.equal(r.pass, false);
  assert.deepEqual(r.findings.map((f) => [f.file, f.line]), [["README.md", 3]]);
  assert.match(r.findings[0].message, /says "beta" but gel.json status is "active"/);
});

test("experimental and archived repos may say beta", () => {
  for (const s of ["experimental", "archived"]) assert.equal(check(s, { "README.md": "Beta\n" }).pass, true, s);
});

test("identifiers, versions, code and inline scripts are not wording", () => {
  const r = check("production", {
    "README.md": "Uses client.beta and anthropic-beta. Ships 2.0.0-beta.3.\n\n```\nbeta\n```\nRun `x --beta`.\n",
    "index.html": "<script>const mode = 'beta';</script>\n<style>.beta{}</style>\n",
  });
  assert.deepEqual(r.findings, []);
});

test("only the README and landing pages are read, never test fixtures or deep pages", () => {
  const r = check("active", { "README.md": "# x\n", "tests/fixtures/index.html": "beta\n", "a/b/c/d/e/f/index.html": "beta\n", "src/app.js": "// beta\n" });
  assert.equal(r.pass, true);
});

test("findings stop at five so a long beta page does not flood the report", () => {
  const r = check("active", { "README.md": "beta\n".repeat(20) });
  assert.equal(r.findings.length, 5);
});

test("landing JS strings and deep landing pages are read, code and comments are not", () => {
  const bad = check("active", { "src/strings.js": "const s = {\n  pill: (n) => `Beta · ${n}`,\n};\n", "services/app/web/public/index.html": "<p>x</p>\n<b>Free beta limits</b>\n" });
  assert.deepEqual(bad.findings.map((f) => [f.file, f.line]), [["src/strings.js", 2], ["services/app/web/public/index.html", 2]]);
  const good = check("active", { "src/page.js": "// a beta tag\nconst mode = \"beta\";\n", "src/worker.js": "const s = 'now in beta';\n" });
  assert.deepEqual(good.findings, []);
});

test("wording beside a script or style on the same line is read, what is inside one is not", () => {
  const lines = (html) => check("active", { "index.html": html }).findings.map((f) => f.line);
  assert.deepEqual(lines("<script>init()</script><p>Now in beta</p>\n"), [1]);
  assert.deepEqual(lines("<p>Now in beta</p><style>\n.x{}\n</style>\n"), [1]);
  assert.deepEqual(lines("<script>\nconst mode = 'beta';\n</script >\n<p>Beta</p>\n"), [4]);
  assert.deepEqual(lines("<style>.beta{}</style><script>const a = 'beta';</script>\n"), []);
});
