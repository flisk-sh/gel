import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

// A list that is still a promise has no .filter, and the run of that fixer dies before it opens anything.
test("autofix waits for every list of repositories that comes from an async function", () => {
  const asyncNames = readdirSync(new URL("../lib/", import.meta.url))
    .filter((f) => f.endsWith(".mjs"))
    .flatMap((f) => [...read(`lib/${f}`).matchAll(/export async function (\w+)/g)].map((m) => m[1]));
  assert.ok(asyncNames.includes("reposWithWords"));
  const script = read("scripts/autofix.mjs");
  const bare = asyncNames.filter((name) => script.includes(`onlySafeRepos(${name}(`));
  assert.deepEqual(bare, []);
});
