import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fixCodeScan, repoLocks } from "../lib/fix-codescan.mjs";
import { syncDriftedLocks, keepSynced, syncLock } from "../lib/lock-sync.mjs";
import { outsideOf } from "../lib/fixers.mjs";

// flisk-sh/flisk-template-launch#58: bun.lock behind package.json, so the freeze was left out and the PR stayed red.
const WF = ".github/workflows/ci.yml";
const repo = () => {
  const root = mkdtempSync(join(tmpdir(), "gel-lsync-"));
  mkdirSync(join(root, ".github/workflows"), { recursive: true });
  writeFileSync(join(root, "package.json"), '{"dependencies":{"a":"^2"}}');
  writeFileSync(join(root, "bun.lock"), "old");
  writeFileSync(join(root, WF), "jobs:\n  t:\n    steps:\n      - run: bun install\n");
  return root;
};
const finding = { file: WF, line: 4, message: "install from the lockfile (S8543)" };

test("a drifted lockfile is regenerated and carried with the frozen install", () => {
  const root = repo();
  let synced = false;
  const sync = (dir) => { writeFileSync(join(dir, "bun.lock"), "new"); synced = true; return true; };
  const verify = () => synced;
  const files = ["package.json", "bun.lock", WF];
  const kept = syncDriftedLocks(root, files, { verify, sync });
  const res = fixCodeScan("frozen-install", root, [finding], files, { verify });
  res.files.push(...keepSynced(root, kept, res.fixed));
  assert.match(readFileSync(join(root, WF), "utf8"), /bun install --frozen-lockfile/);
  assert.deepEqual(res.files.sort(), [WF, "bun.lock"].sort());
  assert.deepEqual(outsideOf("frozen-install", res.files), []);
  assert.deepEqual(outsideOf("install-ignore-scripts", res.files), []);
});

test("a lockfile the sync cannot fix is put back and the line is not frozen", () => {
  const root = repo();
  const sync = (dir) => { writeFileSync(join(dir, "bun.lock"), "broken"); return true; };
  const files = ["package.json", "bun.lock", WF];
  assert.deepEqual(syncDriftedLocks(root, files, { verify: () => false, sync }), []);
  assert.equal(readFileSync(join(root, "bun.lock"), "utf8"), "old");
  const res = fixCodeScan("frozen-install", root, [finding], files, { verify: () => false });
  assert.deepEqual(res.files, []);
  assert.equal(res.unresolved.length, 1);
});

test("syncLock asks the tool, and a lockfile no line froze is put back", () => {
  const root = repo();
  assert.equal(repoLocks(root, ["package.json"], () => false).bun, false);
  writeFileSync(join(root, "bun.lock"), "new");
  assert.deepEqual(keepSynced(root, [["bun.lock", Buffer.from("old")]], 0), []);
  assert.equal(readFileSync(join(root, "bun.lock"), "utf8"), "old");
  const calls = [];
  assert.equal(syncLock("/x", "bun", (cmd, args) => { calls.push([cmd, ...args].join(" ")); return { status: 0 }; }), true);
  assert.equal(calls[0], "bun install --lockfile-only --ignore-scripts");
  assert.equal(syncLock("/x", "bun", () => ({ status: 1 })), false);
  assert.equal(syncLock("/x", "pnpm", () => ({ status: 0 })), false);
});
