// templates/shared/trace/trace.js: a Worker's problems go to Flisk Traces without a key (connectors ADR 0149).
import { test } from "node:test";
import assert from "node:assert/strict";
import { browserProblem, cleanMessage, failed, placeOf, sendTrace, traced } from "../templates/shared/trace/trace.js";

const SHA = "0123456789abcdef0123456789abcdef01234567";
function setup(report = async () => ({ ok: true })) {
  const rows = [], work = [];
  const env = { TRACES: { report: async (row) => { rows.push(row); return report(row); } }, CF_VERSION_METADATA: { tag: SHA } };
  return { rows, env, ctx: { waitUntil: (p) => work.push(p) }, done: () => Promise.all(work) };
}
const req = (path = "/api/check?email=a@b.c") => new Request(`https://learn.flisk.si${path}`);
const quiet = async (fn) => { const { warn } = console; console.warn = () => {}; try { return await fn(); } finally { console.warn = warn; } };

test("a normal answer sends nothing and is the same object", async () => {
  const s = setup(), res = new Response("ok");
  assert.equal(await traced(async () => res)(req(), s.env, s.ctx), res);
  await s.done();
  assert.deepEqual(s.rows, []);
});

test("an error the app caught is reported with its name, place and commit, once", async () => {
  const s = setup();
  const handler = async (r) => { try { null.x; } catch (e) { failed(r, e); return new Response("no", { status: 500 }); } };
  assert.equal((await traced(handler)(req(), s.env, s.ctx)).status, 500);
  await s.done();
  assert.equal(s.rows.length, 1);
  const [row] = s.rows;
  assert.match(row.why, /^TypeError: Cannot read properties of null \(reading 'x'\)$/);
  assert.match(row.detail, /shared-trace\.test\.mjs:\d+:\d+$/);
  assert.deepEqual([row.route, row.kind, row.status, row.sha], ["/api", "error", 500, SHA]);
});

test("a thrown error is reported and still thrown", async () => {
  const s = setup(), boom = new RangeError("boom");
  await assert.rejects(traced(async () => { throw boom; })(req(), s.env, s.ctx), (e) => e === boom);
  await s.done();
  assert.equal(s.rows[0].why, "RangeError: boom");
});

test("a 5xx without an error, a 429 and a slow answer are rows; a 404 is not", async () => {
  const s = setup();
  for (const status of [502, 429, 404]) await traced(async () => new Response("", { status }))(req(), s.env, s.ctx);
  await traced(async () => { await new Promise((r) => setTimeout(r, 15)); return new Response(""); }, { slowMs: 1 })(req(), s.env, s.ctx);
  await s.done();
  assert.deepEqual(s.rows.map((r) => r.kind), ["error", "capped", "slow"]);
});

test("the route is the first part of the path, or a fixed path the app listed", async () => {
  const s = setup(), h = traced(async () => new Response("", { status: 500 }), { routes: ["/api/check"] });
  await h(req("/api/check?q=secret"), s.env, s.ctx);
  await h(req("/people/jane-doe"), s.env, s.ctx);
  await s.done();
  assert.deepEqual(s.rows.map((r) => r.route), ["/api/check", "/people"]);
});

test("a message loses quoted text, addresses, emails, keys and ids", () => {
  assert.equal(cleanMessage(`Unexpected token 'h', "hello from Jane" is not valid JSON`), "Unexpected token 'h', [text] is not valid JSON");
  assert.equal(cleanMessage('bad "never closed Jane'), "bad [text]");
  assert.equal(cleanMessage("fetch https://x.dev/u/jane?k=1 failed for jane@x.dev"), "fetch [address] failed for [email]");
  assert.equal(cleanMessage("key sk_live12345678 refused, Bearer abc.def"), "key [key] refused, [key]");
  assert.equal(cleanMessage("no row 3f2a9c1e-1111-2222-3333-444455556666"), "no row [id]");
  assert.equal(cleanMessage("x".repeat(999)).length, 160);
});

test("the place skips code that is not ours, and a missing stack is fine", () => {
  assert.equal(placeOf({ stack: "Error: x\n    at fetch (node:internal/x:1:2)\n    at async save (file:///srv/app/index.js:12:7)" }), "save index.js:12:7");
  assert.equal(placeOf({ stack: "Error: x\n    at index.js:3:4" }), "index.js:3:4");
  assert.equal(placeOf("just text"), undefined);
});

test("without the binding nothing happens, and a broken Traces changes nothing", async () => {
  assert.doesNotThrow(() => sendTrace({}, undefined, { route: "/", kind: "error", why: "x" }));
  const s = setup(async () => { throw new Error("down"); });
  await quiet(async () => {
    assert.equal((await traced(async () => new Response("", { status: 500 }))(req(), s.env, s.ctx)).status, 500);
    await s.done();
  });
});

test("errors of a browser are taken only when the app asks, from its own pages, and are never of the kind that reverts", async () => {
  const s = setup(), page = async () => new Response("page", { status: 404 });
  const post = (origin, body) => { const text = JSON.stringify(body); return new Request("https://learn.flisk.si/api/trace", { method: "POST", body: text, headers: { origin, "content-length": String(text.length) } }); };
  const report = { name: "TypeError", message: 'x is not a function "my secret"', file: "https://learn.flisk.si/app.js?u=1", line: 3, col: 7, page: "/labs/jane" };
  assert.equal((await traced(page)(post("https://learn.flisk.si", report), s.env, s.ctx)).status, 404, "off by default");
  const h = traced(page, { browser: true });
  assert.equal((await h(post("https://evil.example", report), s.env, s.ctx)).status, 204);
  await s.done();
  assert.deepEqual(s.rows, []);
  await h(post("https://learn.flisk.si", report), s.env, s.ctx);
  await s.done();
  assert.deepEqual(s.rows, [{ route: "/labs", kind: "unexpected", why: "browser: TypeError", detail: "app.js:3:7", sha: SHA }]);
  for (let i = 0; i < 20; i++) await h(post("https://learn.flisk.si", report), s.env, s.ctx);
  await s.done();
  assert.ok(s.rows.length <= 10, "capped in a minute");
  const why = (message) => browserProblem(JSON.stringify({ ...report, message })).why;
  assert.equal(why("Cannot read properties of undefined (reading 'privateDraft42')"), "browser: TypeError: read of a missing value");
  for (const typed of ["Cannot save draft: family trip plans", "'#jane doe' is not a valid selector"]) assert.equal(why(typed), "browser: TypeError", typed);
  assert.equal(browserProblem(JSON.stringify({ ...report, name: "PrivateDraftError", message: "rm -rf notes is not a function" })).why, "browser: Error: is not a function");
  assert.equal(browserProblem("nonsense"), null);
  assert.equal(browserProblem(JSON.stringify({ ...report, page: "//[" })), null);
  const script = await (await h(new Request("https://learn.flisk.si/api/trace.js"), s.env, s.ctx)).text();
  assert.doesNotThrow(() => new Function(script));
});

test("a typed draft in an error message leaves neither the page nor the Worker", async () => {
  const script = await (await traced(() => new Response("page"), { browser: true })(new Request("https://learn.flisk.si/api/trace.js"), {})).text();
  const on = {}, sent = [];
  new Function("addEventListener", "navigator", "location", script)((type, f) => (on[type] = f), { sendBeacon: (path, body) => sent.push(body) }, { origin: "https://learn.flisk.si", pathname: "/labs/a" });
  for (const message of ["Cannot save draft: family trip plans", "Cannot read properties of undefined (reading 'privateDraft42')"]) on.error({ error: { name: "Error", message }, filename: "https://learn.flisk.si/app.js", lineno: 1, colno: 2 });
  assert.deepEqual(sent.map((b) => JSON.parse(b).message), ["", "read of a missing value"]);
  assert.deepEqual(sent.map((b) => browserProblem(b).why), ["browser: Error", "browser: Error: read of a missing value"]);
  assert.doesNotMatch(sent.join(), /privateDraft42|family trip/);
});

test("an app with its own reporter takes only the browser's part", async () => {
  const { fromBrowser } = await import("../templates/shared/trace/trace.js");
  assert.equal(await fromBrowser(new Request("https://app.example/api/other"), {}), null);
  const script = await fromBrowser(new Request("https://app.example/api/trace.js"), {});
  assert.match(await script.text(), /sendBeacon\('\/api\/trace'/);
});
