// The ledger is switched off (docs/adr/0121): nothing starts its job, and its Worker only says that it is off.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isOff, offAnswer } from "../ledger/off.mjs";

const file = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("the Worker is set to off, and asks before it touches the storage", () => {
  assert.match(file("ledger/wrangler.toml"), /^OFF = "1"$/m);
  assert.equal(isOff({ OFF: "1" }), true);
  assert.equal(isOff({}), false);
  const worker = file("ledger/worker.mjs");
  assert.ok(worker.indexOf("return offAnswer(") < worker.indexOf("env.LEDGER.get"));
  assert.match(worker, /async alarm\(\) \{\n {4}if \(isOff\(this\.env\)\) return;/);
});

test("the page and the health check answer 200, and nothing can send to it", async () => {
  assert.match(await offAnswer("GET", "/").text(), /switched off/);
  assert.deepEqual(await offAnswer("GET", "/health").json(), { ok: true, off: true });
  for (const path of ["/v1/events", "/v1/signals", "/v1/token", "/v1/commands/take"]) assert.equal(offAnswer("POST", path).status, 410, path);
});

test("nothing starts the ledger's job by itself, and no alarm is raised for its silence", () => {
  const on = file(".github/workflows/ledger.yml").match(/^on:\n((?: .*\n)+)/m)[1];
  assert.equal(on, "  workflow_dispatch:\n");
  assert.doesNotMatch(file("scripts/heartbeat.mjs"), /ledger\.yml/);
  assert.doesNotMatch(file(".github/workflows/schedule-watchdog.yml"), /ledger-health/);
});
