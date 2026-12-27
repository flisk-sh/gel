// What the generated privacy page says is stored: tables from any SQL file or from code, wrangler bindings, browser storage keys, and what it says
// when it cannot read something. Also: hostile text must stay cheap and must not crash (gel PR 501 hung for 25 s and crashed on a table called toString).
import { test } from "node:test";
import assert from "node:assert/strict";
import { collectFacts, factsHash } from "../house/flisk/privacy-page/index.mjs";
import { render } from "../lib/fix-privacy-page.mjs";

const factsOf = (files) => collectFacts(Object.keys(files), (f) => files[f] ?? "");
const SCHEMA = "-- chat\nCREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT, created INTEGER);\nCREATE TABLE messages (\n  id TEXT, body TEXT NOT NULL, price NUMERIC(10, 2), PRIMARY KEY (id)\n);\nALTER TABLE users ADD COLUMN locale TEXT;\n";
const WRANGLER = [
  'name = "x"', "[[d1_databases]]", 'binding = "DB"', 'database_name = "x"', 'database_id = "abc"',
  "[[kv_namespaces]]", 'binding = "CACHE"', 'id = "1"',
  "[[r2_buckets]]", 'binding = "FILES"', 'bucket_name = "f"',
  "[[durable_objects.bindings]]", 'name = "ROOM"', 'class_name = "Room"',
].join("\n");

test("a schema.sql at the root is read, not only migrations/", () => {
  const f = factsOf({ "wrangler.toml": WRANGLER, "schema.sql": SCHEMA });
  assert.deepEqual(f.tables, { messages: ["body", "id", "price"], users: ["created", "email", "id", "locale"] });
});

test("a SQL file in any folder is read, a test fixture is not", () => {
  const f = factsOf({ "db/init.sql": "CREATE TABLE a (x TEXT);", "tests/fixtures/b.sql": "CREATE TABLE b (y TEXT);", "migrations/0001.sql": "CREATE TABLE c (z TEXT);" });
  assert.deepEqual(Object.keys(f.tables), ["a", "c"]);
});

test("CREATE TABLE written in code is listed", () => {
  const f = factsOf({ "src/db.js": "await env.DB.exec(`CREATE TABLE IF NOT EXISTS visits (id INTEGER PRIMARY KEY, path TEXT)`);" });
  assert.deepEqual(f.tables, { visits: ["id", "path"] });
});

test("KV, R2, Durable Object and D1 bindings are listed from wrangler.toml and wrangler.jsonc", () => {
  assert.deepEqual(factsOf({ "wrangler.toml": WRANGLER }).bindings, { d1: ["DB"], kv: ["CACHE"], r2: ["FILES"], durableObjects: ["ROOM"], queues: [] });
  const json = '{ "d1_databases": [{ "binding": "DB", "database_name": "x" }], "kv_namespaces": [{ "binding": "K" }], "r2_buckets": [{ "binding": "B" }], "durable_objects": { "bindings": [{ "name": "DO", "class_name": "C" }] } }';
  assert.deepEqual(factsOf({ "wrangler.jsonc": json }).bindings, { d1: ["DB"], kv: ["K"], r2: ["B"], durableObjects: ["DO"], queues: [] });
});

test("localStorage, sessionStorage and IndexedDB keys are listed, from code and from html", () => {
  const f = factsOf({
    "src/app.js": "const KEY = 'chat-draft'; localStorage.setItem(KEY, x); localStorage.setItem('theme', t); sessionStorage.setItem(\"tab\", 1); sessionStorage['k2'] = 1; indexedDB.open('offline-cache', 2);",
    "public/index.html": "<script>localStorage.lang = 'en'; localStorage.getItem('read-only');</script>",
  });
  assert.deepEqual(f.browserStorage, { localStorage: ["chat-draft", "lang", "theme"], sessionStorage: ["k2", "tab"], indexedDB: ["offline-cache"] });
});

test("the cookie list never holds max-age or other attribute names", () => {
  const f = factsOf({ "src/a.js": "res.headers.set('cache-control', 'public, max-age=3600'); const c = `sid=${id}; Path=/; HttpOnly; Max-Age=86400`;" });
  assert.ok(!f.cookies.includes("max-age") && !f.cookies.includes("Max-Age"));
  assert.deepEqual(f.cookies, ["sid"]);
});

test("a page with facts lists them; a bound database with no readable tables says so", () => {
  const page = render(factsOf({ "wrangler.toml": WRANGLER, "schema.sql": SCHEMA }), { repo: "flisk-sh/x", date: "2026-12-22" });
  for (const s of ["- `users`: created, email, id, locale", "Key-value store: `CACHE`", "File store (R2 bucket): `FILES`", "Durable Object: `ROOM`"]) assert.ok(page.includes(s), s);
  const unread = render(factsOf({ "wrangler.toml": WRANGLER }), { repo: "flisk-sh/x", date: "2026-12-22" });
  assert.match(unread, /The database `DB` is bound, but GEL could not read its tables/);
  assert.doesNotMatch(unread, /Not found/);
});

test("with nothing readable the page says GEL could not read it, never that nothing is stored", () => {
  const page = render(factsOf({ "src/a.js": "export default {}" }), { repo: "flisk-sh/x", date: "2026-12-22" });
  assert.match(page, /what the app keeps is unread/);
  assert.doesNotMatch(page, /nothing is stored\./i);
});

test("the facts hash changes when a table is added, so the page goes stale", () => {
  assert.notEqual(factsHash(factsOf({ "schema.sql": "CREATE TABLE a (x TEXT);" })), factsHash(factsOf({ "schema.sql": "CREATE TABLE a (x TEXT, y TEXT);" })));
});

test("names that are properties of every object do not crash it", () => {
  const sql = "CREATE TABLE toString (a TEXT); CREATE TABLE __proto__ (b TEXT); CREATE TABLE constructor (c TEXT); ALTER TABLE hasOwnProperty ADD COLUMN d TEXT;";
  const code = "localStorage.setItem('toString', 1); localStorage.__proto__ = 1; sessionStorage.constructor = 2; const toString = `toString=1; Path=/; Max-Age=60`;";
  const f = factsOf({ "schema.sql": sql, "src/a.js": code });
  assert.deepEqual(f.tables.toString, ["a"]);
  assert.deepEqual(Object.keys(f.tables), ["__proto__", "constructor", "hasOwnProperty", "toString"]);
  assert.doesNotThrow(() => render(f, { repo: "flisk-sh/x", date: "2026-12-22" }));
  assert.doesNotThrow(() => JSON.stringify(f));
});

test("hostile text stays cheap: long runs, unbalanced brackets, many tables", () => {
  const big = {
    "a.sql": "CREATE TABLE t (" + "(".repeat(300_000),
    "b.sql": "CREATE" + " ".repeat(400_000) + "TABLE",
    "c.sql": Array.from({ length: 20_000 }, (_, i) => `CREATE TABLE t${i} (id TEXT);`).join("\n"),
    "src/d.js": "localStorage.setItem(" + "'a".repeat(200_000),
    "src/e.js": "indexedDB.open(" + "(".repeat(200_000),
    "src/f.js": "`x=1; Path=/; Max-Age=${" + "f(".repeat(100_000),
    "wrangler.toml": "[[d1_databases]]" + "x".repeat(300_000) + "\n[[kv_namespaces]]".repeat(5000),
  };
  const t = Date.now();
  const f = factsOf(big);
  const page = render(f, { repo: "flisk-sh/x", date: "2026-12-22" });
  assert.ok(Date.now() - t < 3000, `took ${Date.now() - t} ms`);
  assert.ok(Object.keys(f.tables).length <= 200);
  assert.ok(page.length < 200_000);
});
