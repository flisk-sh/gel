import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { lockInSync, repoLocks } from "../lib/fix-codescan.mjs";
import { run } from "../guards/tests-with-change/index.mjs";

const repo = (files) => {
  const root = mkdtempSync(join(tmpdir(), "gel-sync-"));
  for (const [f, text] of Object.entries(files)) writeFileSync(join(root, f), text);
  return root;
};

test("a lockfile that is behind package.json is not frozen", () => {
  const r = repo({ "package.json": "{}", "bun.lock": "" });
  assert.equal(repoLocks(r, ["package.json"], () => true).bun, true);
  assert.equal(repoLocks(r, ["package.json"], () => false).bun, false);
  assert.equal(repoLocks(repo({ "package.json": "{}" }), ["package.json"], () => true).bun, false);
  assert.equal(lockInSync("/x", "bun", () => ({ status: 1 })), false);
  assert.equal(lockInSync("/x", "bun", () => ({ status: 0 })), true);
  assert.equal(lockInSync("/x", "bun", () => ({ error: new Error("ENOENT") })), true);
});

test("the autofix's own branch is not asked for a test", () => {
  const changes = [{ status: "M", file: "src/a.ts" }];
  assert.equal(run({ changes, cfg: {}, ctx: { prHead: "gel/fix-html-sanitization" } }).pass, true);
  // a pin bump brings new copies of GEL's shared files, and only that exact branch
  assert.equal(run({ changes, cfg: {}, ctx: { prHead: "gel/bump-pin" } }).pass, true);
  assert.equal(run({ changes, cfg: {}, ctx: { prHead: "gel/bump-pin-mine" } }).pass, false);
  assert.equal(run({ changes, cfg: {}, ctx: { prHead: "feature/x" } }).pass, false);
  assert.equal(run({ changes, cfg: {} }).pass, false);
});
