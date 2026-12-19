import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { caughtBy, loadGuards, report } from "../scripts/sonar-parity.mjs";

test("an alert is caught when a guard reports the file near the line", async () => {
  const guards = await loadGuards(fileURLToPath(new URL("..", import.meta.url)));
  assert.ok(caughtBy(guards, "Dockerfile", 2, "FROM node\nRUN bun install\n").includes("docker-hardening"));
  assert.deepEqual(caughtBy(guards, "a.md", 1, "hello"), []);
});

test("the report lists only misses, most frequent first", () => {
  const out = report([{ tool: "S", rule: "a", caught: [] }, { tool: "S", rule: "b", caught: [] }, { tool: "S", rule: "b", caught: [] }, { tool: "S", rule: "c", caught: ["x"] }]);
  assert.match(out, /1 of 4/);
  assert.ok(out.indexOf("S b") < out.indexOf("S a"));
  assert.doesNotMatch(out, /S c/);
});
