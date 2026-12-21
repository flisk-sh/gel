import { test } from "node:test";
import assert from "node:assert/strict";
import { hitsFor } from "../guards/cleartext-url/index.mjs";

const f = "cli/src/utils/infra-presets.ts";
const lines = (text) => hitsFor(f, text).map((h) => h.line);

test("a literal {name} placeholder host is flagged, as SonarCloud does", () => {
  assert.deepEqual(lines('provides: { QDRANT_URL: "http://{name}:6333" },\n'), [1]);
  assert.match(hitsFor(f, 'const u = "http://{name}:9000";\n')[0].message, /http:\/\/\{name\}/);
});

test("amqp:// and smtp:// in code are clear text too, with credentials skipped", () => {
  const hits = hitsFor(f, 'AMQP_URL: "amqp://guest:guest@{name}:5672",\nSMTP_URL: "smtp://{name}:1025",\nOK: "amqps://mq.acme.dev",\n');
  assert.deepEqual(hits.map((h) => h.line), [1, 2]);
  assert.match(hits[0].message, /use amqps:\/\//);
});

test("hosts filled in at run time and loopback still pass", () => {
  assert.deepEqual(lines('const a = `http://${host}/x`;\nconst b = "amqp://guest:guest@localhost:5672";\nconst c = "http://<%= h %>/";\nconst d = "http://app.my-shop.localhost";\n'), []);
});
