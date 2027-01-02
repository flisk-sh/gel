import { test } from "node:test";
import assert from "node:assert/strict";
import { run } from "../guards/mixed-words/index.mjs";
import { addressTest, fixLinks, moveAddresses } from "../lib/fix-mixed-words.mjs";
import { addressPlan, parseAddresses } from "../lib/page-address.mjs";

const TABLE = "## Page addresses\n\n| Kind | Address to use | Old addresses | Note |\n| --- | --- | --- | --- |\n| Sign out | `/auth/signout` | `/auth/logout`, `/logout` | |\n| Sign in | `/auth/start` | `/login`, `/auth/github` (also a callback) | |\n\n## Other\n\n| a | `/x` | `/y` | |\n";
const addresses = parseAddresses(TABLE);
const move = (text, configs) => moveAddresses(addressPlan(addresses, new Map([["src/a.js", text]]), configs), () => text);
const SITE = "if (url.pathname === '/logout') return out();\nconst html = `<a href=\"/logout?as=1\">Sign out</a>`;\nif (p !== '/logout') go();";

test("the table gives the addresses GEL may move; one with a note is for a person", () => {
  assert.deepEqual(addresses, [{ from: "/auth/logout", to: "/auth/signout" }, { from: "/logout", to: "/auth/signout" }, { from: "/login", to: "/auth/start" }]);
});

test("a route takes both addresses and the links use the new one", () => {
  const res = move(SITE);
  assert.equal(res.texts.get("src/a.js"), "if ((url.pathname === '/auth/signout' || url.pathname === '/logout')) return out();\nconst html = `<a href=\"/auth/signout?as=1\">Sign out</a>`;\nif ((p !== '/auth/signout' && p !== '/logout')) go();");
  assert.deepEqual([res.fixed, res.unresolved, res.rows], [3, [], [["src/a.js", "/auth/signout", "/logout"]]]);
});

test("once moved, nothing is left to do", () => {
  assert.deepEqual(addressPlan(addresses, new Map([["src/a.js", move(SITE).texts.get("src/a.js")]])), []);
});

test("an address the repository does not serve, or serves in a way no rule reads, stays", () => {
  assert.deepEqual(move("go('/logout'); const u = `https://x.example/logout`;").texts.size, 0);
  for (const more of ["const routes = ['/me', '/logout'];", "const u = new URL('/logout', OTHER);"]) {
    const res = move(`${SITE}\n${more}`);
    assert.deepEqual([res.texts.size, res.unresolved.length > 0], [0, true], more);
  }
  assert.equal(move(SITE, new Map([["wrangler.toml", 'run_worker_first = ["/logout"]']])).texts.size, 0);
});

test("the change brings a test that both addresses are served", () => {
  const tree = ["src/a.js", "test/b.test.js"], read = (f) => ({ "test/b.test.js": 'import { test } from "bun:test";' })[f] ?? null;
  const made = addressTest([["src/a.js", "/auth/signout", "/logout"]], tree, (f) => read(f) ?? "");
  assert.equal(made.path, "test/one-address.test.js");
  assert.match(made.content, /\[\["\.\.\/src\/a\.js","\/auth\/signout","\/logout"\]\]/);
});

test("the guard reports what the fixer would move", () => {
  const findings = run({ files: ["src/a.js"], read: () => SITE, ctx: { glossary: TABLE } }).findings;
  assert.equal(findings.length, 3);
  assert.match(findings[0].message, /old address: the glossary says \/auth\/signout/);
});

const RULE = `**A page is a path, not a query**\n\n${TABLE}`;

test("a page named after the question mark is reported, where the glossary says a page is a path", () => {
  const site = "const a = `<a href=\"/console?section=keys\">`;\nfetch(`/repos?per_page=100&page=2`);\nconst b = 'https://example.com/?tab=keys';\nconst c = '?tab=agents';\n// href='?section=old'";
  const at = (glossary) => run({ files: ["src/a.js"], read: () => site, ctx: { glossary } }).findings.map((f) => f.line);
  assert.deepEqual(at(RULE), [1, 4]);
  assert.deepEqual(at(TABLE), []);
});

test("links to a site that moved change; other sites, unknown pages and tests of a redirect stay", () => {
  const src = new Map([["src/a.js", "a('https://inference.flisk.si/?section=keys&utm_source=x'); b('https://fleet.flisk.si/console?section=usage'); c('https://chat.flisk.si/settings?section=ai'); d('https://ads.flisk.si/console?section=keys'); e('https://inference.flisk.si/?section=nope')"]]);
  const res = fixLinks(src, new Map([["tests/a.test.js", "ok('https://fleet.flisk.si/console?section=usage'); old('https://host.flisk.si/console?section=keys')"]]));
  assert.equal(res.texts.get("src/a.js"), "a('https://inference.flisk.si/keys?utm_source=x'); b('https://fleet.flisk.si/activity'); c('https://chat.flisk.si/settings/ai'); d('https://ads.flisk.si/console?section=keys'); e('https://inference.flisk.si/?section=nope')");
  assert.equal(res.texts.get("tests/a.test.js"), "ok('https://fleet.flisk.si/activity'); old('https://host.flisk.si/console?section=keys')");
  assert.equal(res.fixed, 3);
});

test("a form that posts under a section's own path is not a page, so it is left where its route is reached", () => {
  const source = (gate) => new Map([["src/index.js", `if (${gate}) {
  if (path === "/console/keys") return createKey();
}
const form = '<form method="post" action="/console/keys">';`]]);
  const table = [{ from: "/console/keys", to: "/keys" }];
  assert.deepEqual(addressPlan(table, source('path.startsWith("/console/")')), []);
  // with no such gate the route is the site's to move
  assert.equal(addressPlan(table, source("signedIn")).length, 1);
});
