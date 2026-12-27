// The call counter every MCP site copies (templates/shared/mcp-count/counter.js): the total is right, and asking for it again reads no rows.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { addCall, CallCounter, totalCalls } from "../templates/shared/mcp-count/counter.js";

function site() {
  const db = new DatabaseSync(":memory:"), asked = [];
  let object;
  const start = () => { object = new CallCounter({ storage: { sql: { exec: (q, ...values) => { asked.push(q); return db.prepare(q).all(...values); } } } }); };
  start();
  const namespace = { idFromName: (n) => n, get: () => ({ fetch: (url, init) => object.fetch(new Request(url, init)) }) };
  return { namespace, start, sums: () => asked.filter((q) => q.startsWith("SELECT")).length };
}

test("the total follows every call and is read from storage once", async () => {
  const { namespace, sums } = site();
  await addCall(namespace, "search");
  assert.equal(await totalCalls(namespace), 1);
  await addCall(namespace, "search");
  await addCall(namespace, "fetch");
  for (let i = 0; i < 5; i++) assert.equal(await totalCalls(namespace), 3);
  assert.equal(sums(), 1);
});

test("an object that starts again reads the stored total", async () => {
  const { namespace, start, sums } = site();
  assert.equal(await totalCalls(namespace), 0);
  await addCall(namespace, "search");
  start();
  assert.equal(await totalCalls(namespace), 1);
  assert.equal(sums(), 2);
});

test("storage that is stopped for the day is no total, and a call it cannot count still works", async (t) => {
  t.mock.method(console, "error", () => {});
  const namespace = { idFromName: (n) => n, get: () => ({ fetch: async () => { throw new Error("Exceeded allowed rows read or written in Durable Objects free tier."); } }) };
  await addCall(namespace, "search");
  assert.equal(await totalCalls(namespace), undefined);
});
