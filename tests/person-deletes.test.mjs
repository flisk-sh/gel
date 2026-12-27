import { test } from "node:test";
import assert from "node:assert/strict";
import { address, body, manyIn, SERVICES } from "../lib/person-deletes.mjs";

test("only a clear answer of the service itself counts", () => {
  assert.equal(manyIn("ship", { service: "ship", many: true }), true);
  assert.equal(manyIn("ship", { service: "ship", many: false }), false);
  for (const bad of [null, {}, { service: "chat", many: true }, { service: "ship", many: "yes" }, { error: "no token" }]) assert.equal(manyIn("ship", bad), null);
});

test("the issue names the services and tells the owner", () => {
  const text = body(["ship", "chat"], new Date("2026-12-23T10:00:00Z"));
  assert.match(text, /^@odykyi: .*2026-12-23T10:00 UTC in: \*\*ship\*\*, \*\*chat\*\*\./);
  assert.equal(address("ship"), "https://ship.flisk.si/person-data?check=limit");
  assert.equal(new Set(SERVICES).size, SERVICES.length);
});

test("Login is watched, at its own address", () => {
  assert.ok(SERVICES.includes("login"));
  assert.equal(address("login"), "https://login.flisk.si/person-data?check=limit");
});

test("host and inference are watched", () => {
  assert.ok(SERVICES.includes("host"));
  assert.equal(address("inference"), "https://inference.flisk.si/person-data?check=limit");
});

test("search is watched", () => {
  assert.ok(SERVICES.includes("search"));
  assert.equal(address("search"), "https://search.flisk.si/person-data?check=limit");
});
