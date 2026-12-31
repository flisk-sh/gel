import test from "node:test";
import assert from "node:assert/strict";
import { hitsFor } from "../guards/docker-hardening/index.mjs";

test("only a stage that starts from one with a plain user keeps it", () => {
  assert.equal(hitsFor("Dockerfile", "FROM node:22 AS run\nUSER node\nFROM run AS production\n").length, 0);
  assert.equal(hitsFor("Dockerfile", "FROM node:22 AS run\nUSER node\nFROM node:22\n").length, 1);
});

test("an install before --lockfile-only and a wide glob are still found", () => {
  assert.equal(hitsFor("Dockerfile", "FROM node:22\nRUN bun install --ignore-scripts && bun install --lockfile-only\nUSER node\n").length, 1);
  assert.equal(hitsFor("Dockerfile", "FROM node:22\nCOPY package.json bun.lock* ./\nCOPY src/* ./\nUSER node\n").length, 2);
});
