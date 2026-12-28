// The size of a change, from its diff (docs/adr/0108).
import { test } from "node:test";
import assert from "node:assert/strict";
import { asked, sizeLines, sizeOf } from "../lib/size.mjs";
import { caseDiff } from "../lib/diff.mjs";
import { loadConfig } from "../lib/config.mjs";

const size = (base, files, more = {}) => sizeOf({ ...caseDiff(base, files), read: (f) => files[f] ?? null, ...more });
const of = (...a) => size(...a).size;

test("a changed text, a test and a document are a patch", () => {
  assert.equal(of({ "src/a.js": "const t = 'Hi';" }, { "src/a.js": "const t = 'Hello';" }), "patch");
  assert.equal(of({}, { "tests/login.test.js": "app.get('/x', f)", "docs/a.html": "<button>" }), "patch");
});

test("a new address, command, button, page or dependency is minor", () => {
  const was = { "src/a.js": "if (pathname === '/a') f();", "package.json": '{"dependencies":{"a":"1"}}' };
  for (const now of [
    { "src/a.js": "if (pathname === '/a') f(); if (url.pathname === '/b') g();" },
    { "src/a.js": "if (pathname === '/a') f(); app.get('/b', g);" },
    { "src/a.js": "if (pathname === '/a') f(); program.command('ship <dir>');" },
    { "src/a.js": "if (pathname === '/a') f(); const x = '<button>Go</button>';" },
    { "public/new.html": "<h1>New</h1>" },
    { "src/pages/New.tsx": "export default () => null;" },
    { "package.json": '{"dependencies":{"a":"2","b":"1"}}' },
    { "package.json": '{"dependencies":{"a":"1"},"bin":{"tool":"x.js"}}' },
  ]) assert.equal(of(was, { ...was, ...now }), "minor", JSON.stringify(now));
  assert.equal(of(was, { ...was, "package.json": '{"dependencies":{"a":"2"},"devDependencies":{"c":"1"}}' }), "patch");
});

test("sign-in, money, a person's data, dropped data and what is gone are major", () => {
  for (const f of ["src/auth.js", "src/login/form.ts", "web/aiLogin.jsx", "src/billing.js", "db/stripe-events.sql", "src/person-data.js"]) assert.equal(of({ [f]: "1" }, { [f]: "2" }), "major", f);
  for (const f of ["src/author.js", "src/person.js", "src/discount.js", "docs/auth.md"]) assert.equal(of({ [f]: "1" }, { [f]: "2" }), "patch", f);
  assert.equal(of({}, { "db/2.sql": "ALTER TABLE a DROP COLUMN b;" }), "major");
  assert.equal(of({ "src/a.js": "app.get('/b', g)" }, { "src/a.js": "" }), "major");
  assert.equal(of({ "public/a.html": "x" }, {}), "major");
  assert.equal(of({ "package.json": '{"name":"t","bin":"t.js"}' }, { "package.json": '{"name":"t"}' }), "major");
  assert.equal(of({ "src/a.js": "1" }, { "src/a.js": "2" }, { subjects: ["feat(api)!: other answer"] }), "major");
});

test("what moved to another file, or into a list, is not gone and not new", () => {
  assert.equal(of({ "src/a.js": "app.get('/b', g)", "src/c.js": "" }, { "src/a.js": "", "src/c.js": "app.get('/b', g)" }), "patch");
  assert.equal(of({ "src/a.js": "if (pathname === '/b') g();" }, { "src/a.js": "const P = new Set(['/b']);" }), "patch");
});

test("a copy from another repository is judged at its source", () => {
  const f = "src/flisk-session.js", copy = (v) => `// gel:shared flisk-session/flisk-session.js 8295b876\n${v}`;
  assert.equal(of({ [f]: copy(1) }, { [f]: copy(2) }), "patch");
  const kit = [{ "kit/session.tsx": "1" }, { "kit/session.tsx": "2" }];
  assert.equal(of(...kit), "major");
  assert.equal(of(...kit, { copies: loadConfig("/nowhere", { GITHUB_REPOSITORY: "flisk-sh/x" }).size.copies }), "patch");
});

test("the title and the description raise the size and never lower it", () => {
  const change = [{ "src/a.js": "1" }, { "src/a.js": "2" }];
  assert.equal(of(...change, { subjects: ["feat: show the hour"] }), "minor");
  assert.equal(of(...change, { subjects: ["fix: hour"], claim: "Why\r\n**Size:** major\r\n" }), "major");
  assert.equal(of({ "src/auth.js": "1" }, { "src/auth.js": "2" }, { subjects: ["chore: x"], claim: "Size: patch" }), "major");
  assert.equal(asked("Size: enormous"), null);
  assert.equal(asked("The size: major point"), null);
});

test("without a base there is no size, and a broken package.json is not a crash", () => {
  assert.equal(sizeOf({ changes: null, readBase: null, read: () => "" }), null);
  assert.deepEqual(sizeLines(null), []);
  assert.equal(of({ "package.json": "{" }, { "package.json": "null" }), "patch");
});

test("the report says the size, at most five reasons, and what is asked for", () => {
  assert.match(sizeLines({ size: "patch", why: [] })[0], /\*\*patch\*\*/);
  const [line] = sizeLines({ size: "minor", why: ["a new page: `x|<b>`", "b", "c", "d", "e", "f", "g"] });
  assert.match(line, /\*\*minor\*\*.*and 2 more\. Before it goes live: open it on a phone/);
  assert.doesNotMatch(line, /[`|<]/);
  assert.match(sizeLines({ size: "major", why: ["x"] })[0], /a person tries it/);
});
