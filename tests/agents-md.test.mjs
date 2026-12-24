// AGENTS.md is what every agent reads first, so what it says about the batch must match the code.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { PRODUCERS } from "../lib/batch/index.mjs";

const root = new URL("../", import.meta.url);
const agents = readFileSync(new URL("AGENTS.md", root), "utf8");
const section = (title) => agents.split(/^## /m).find((s) => s.startsWith(title)) ?? "";

test("AGENTS.md names every batch producer", () => {
  const batch = section("Org changes ride on one branch");
  assert.deepEqual(PRODUCERS.map((p) => p.name).filter((n) => !batch.includes(`\`${n}\``)), []);
});

test("AGENTS.md has one section per subject", () => {
  const titles = [...agents.matchAll(/^## (.+)$/gm)].map((m) => m[1]);
  assert.deepEqual(titles.filter((t, i) => titles.indexOf(t) !== i), []);
});

test("every job the batch section says still runs is a workflow or a job here", () => {
  const dir = new URL(".github/workflows/", root);
  const names = new Set(readdirSync(dir).flatMap((f) =>
    [...readFileSync(new URL(f, dir), "utf8").matchAll(/^(?:name:\s*"?(.+?)"?|  ([\w-]+):)\s*$/gm)].map((m) => m[1] ?? m[2])));
  const jobs = section("Org changes ride on one branch").match(/job of their own \(([^)]+)\)/)?.[1] ?? "";
  const named = [...jobs.matchAll(/`([^`]+)`/g)].map((m) => m[1]);
  assert.ok(named.length > 0);
  assert.deepEqual(named.filter((n) => !names.has(n)), []);
});
