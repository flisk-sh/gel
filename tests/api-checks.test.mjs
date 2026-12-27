// The seven checks on how an API looks (ADR 0082, part 5, and ADR 0088). What each finds is in its cases.json; here is what they share.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { findApi, newOperations, parseSpec, specFiles } from "../lib/api-file.mjs";
import { look, specUrl } from "../lib/api-live.mjs";
import { loadConfig } from "../lib/config.mjs";
import { CARDS, loadGuard } from "../lib/guards.mjs";

const NEW = ["api-spec", "api-version", "api-key", "api-errors", "api-shape", "api-sunset", "api-routes"];
const reader = (files) => ({ files: Object.keys(files), read: (f) => files[f] ?? null, cfg: {} });
const grade = async (check, files, more = {}) => (await loadGuard(check)).run({ ...reader(files), ...more });
const HOUSE = loadConfig(mkdtempSync(join(tmpdir(), "gel-api-")), { GITHUB_REPOSITORY: "flisk-sh/orders" });

test("the seven are in the guard api, report, and none knows a value of ours", () => {
  for (const n of NEW) assert.deepEqual([CARDS[n].guard, CARDS[n].set, CARDS[n].level], ["api", "core", "report"], n);
  assert.equal(HOUSE.api.names, "camelCase");
});

test("a repository changes one value of the house and keeps the rest", () => {
  const root = mkdtempSync(join(tmpdir(), "gel-api-"));
  mkdirSync(join(root, "docs"));
  writeFileSync(join(root, "docs/gel.json"), JSON.stringify({ api: { names: "any" } }));
  const { api } = loadConfig(root, { GITHUB_REPOSITORY: "flisk-sh/search" });
  assert.deepEqual([api.names, api.key, api.list], ["any", "bearer", ["items", "next"]]);
});

const routesAnApi = (files) => { const { files: list, read } = reader(files); return findApi(list, read) !== undefined; };

test("a path string with no routing is not an API", () => {
  for (const text of [
    "const HEALTH = '/v1/models';\nspec.health = HEALTH;\n",
    "axios.get('/api/x', { params });\n",
    "const u = ok ? '/v1/a' : '/v1/b';\n",
    "const c = { health: '/v1/models' };\nstart(c.health);\n",
  ]) assert.equal(routesAnApi({ "src/a.ts": text }), false, text);
  assert.equal(routesAnApi({ "scripts/bench.mjs": "if (path === '/v1/pods') go();\n" }), false);
});

test("every usual way to route a path is an API", () => {
  for (const text of [
    "app.use('/api/', router);\n",
    "app.route('/api/x').get(h);\n",
    "fastify.route({ method: 'GET', url: '/v1/x', handler: h });\n",
    "new URLPattern({ pathname: '/v1/:id' });\n",
    "@Controller('/api/x')\nclass A {}\n",
    "if (['/api/a', '/api/b'].includes(path)) go();\n",
    "const P = { pods: '/v1/pods' };\nif (path === P.pods) go();\n",
  ]) assert.equal(routesAnApi({ "src/a.ts": text }), true, text);
  assert.equal(routesAnApi({ "src/app/api/x/route.ts": "const next = '/api/x/';\nexport const GET = h;\n" }), true);
});

test("an operation that says nothing is three findings, not one per operation", async () => {
  const paths = Object.fromEntries(["a", "b", "c", "d"].map((p) => [`/v1/${p}`, { post: {} }]));
  const { findings } = await grade("api-spec", { "openapi.json": JSON.stringify({ openapi: "3.1.0", paths }) });
  assert.equal(findings.length, 3);
  assert.match(findings[0].message, /4 of 4 operations have no operationId \(POST \/v1\/a, POST \/v1\/b, POST \/v1\/c and 1 more\)/);
});

test("an OpenAPI file is known by its name and its first key, minified too", () => {
  assert.deepEqual(specFiles(["openapi.json", "docs/shop-openapi.yaml", "swagger.yml", "tests/openapi.json", "dist/openapi.json", "src/openapi.js", "examples/openapi.json"]), ["openapi.json", "docs/shop-openapi.yaml", "swagger.yml"]);
  assert.ok(parseSpec("a.json", "{\"openapi\":\"3.1.0\",\"paths\":{}}"));
  assert.equal(parseSpec("openapitools.json", "{\"generator-cli\":{}}"), null);
  assert.equal(parseSpec("a.json", "{\"openapi\":\"3.1.0\",\"paths\":"), null);
});

test("new is a new file or a new version, not one more path", () => {
  const doc = (...paths) => ({ paths: Object.fromEntries(paths.map((p) => [p, { get: {} }])) });
  const added = (head, base) => newOperations(head, base).map((o) => o.path);
  assert.deepEqual(added(doc("/v1/a", "/v2/a"), doc("/v1/a")), ["/v2/a"]);
  assert.deepEqual(added(doc("/v1/a", "/v1/b"), doc("/v1/a")), []);
  assert.deepEqual(added(doc("/a", "/b"), doc("/a")), []);
  assert.deepEqual(added(doc("/a"), null), ["/a"]);
  assert.deepEqual(added({ ...doc("/a"), servers: [{ url: "https://x.example/api/v2" }] }, { ...doc("/a"), servers: [{ url: "https://x.example/api/v1" }] }), ["/a"]);
});

test("a schema that points at itself does not stop the run", async () => {
  const node = { type: "object", properties: { parentNode: { $ref: "#/components/schemas/Node" }, created_at: { type: "string" } } };
  const doc = { openapi: "3.1.0", paths: { "/v1/nodes": { get: { responses: { 200: { content: { "application/json": { schema: { $ref: "#/components/schemas/Node" } } } } } } } }, components: { schemas: { Node: node } } };
  const { findings } = await grade("api-shape", { "openapi.json": JSON.stringify(doc) }, { changes: [{ status: "A", file: "openapi.json" }], readBase: () => null });
  assert.match(findings[0].message, /created_at/);
});

const served = (answers) => async (url) => {
  const [status, type, body] = answers[url.pathname] ?? [404, "application/json", "{}"];
  return new Response(body, { status, headers: { "content-type": type } });
};
const DOC = JSON.stringify({ openapi: "3.1.0", paths: { "/v1/items": { get: { operationId: "items", summary: "Items", responses: { 200: { description: "ok" } } } } } });

test("gel api: the live description is JSON, and an address that is not there answers 404", async () => {
  const good = await look("shop.example", { fetchFn: served({ "/openapi.json": [200, "application/json", DOC] }) });
  assert.deepEqual(good, { url: "https://shop.example/openapi.json", findings: [] });
  const page = await look("https://shop.example/docs", { fetchFn: async () => new Response("<!doctype html><p>Hi", { headers: { "content-type": "text/html" } }) });
  assert.deepEqual(page.findings.map((f) => f.check), ["api-spec", "api-spec"]);
  assert.match(page.findings[1].message, /a web page/);
  const none = await look("shop.example", { fetchFn: served({}) });
  assert.match(none.findings[0].message, /answers 404/);
  assert.equal(specUrl("http://a.example/api/v1/openapi.yaml").href, "http://a.example/api/v1/openapi.yaml");
});

test("gel api --new holds a live API to the rules for a new one", async () => {
  const fetchFn = served({ "/openapi.json": [200, "application/json", DOC.replace("/v1/items", "/items")] });
  assert.deepEqual((await look("shop.example", { fetchFn })).findings, []);
  assert.deepEqual((await look("shop.example", { fetchFn, fresh: true })).findings.map((f) => f.check), ["api-version"]);
});
