import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { run } from "../guards/shared-files/index.mjs";
import { SHARED } from "../guards/shared-files/manifest.mjs";
import { sources, copyOf, manifest, fixSharedFiles } from "../lib/shared-files.mjs";

const NAME = "mcp-count/counter.js";
const text = sources()[NAME];
const judge = (files) => run({ files: Object.keys(files), read: (f) => files[f] ?? null });

test("manifest.mjs matches templates/shared (node scripts/sync-shared-files.mjs --write)", () => {
  assert.equal(readFileSync(new URL("../guards/shared-files/manifest.mjs", import.meta.url), "utf8"), manifest());
  assert.deepEqual(Object.keys(SHARED).sort(), Object.keys(sources()).sort());
});

test("a fresh copy passes; an edit or an old source is found", () => {
  assert.equal(judge({ "src/counter.js": copyOf(NAME, text) }).pass, true);
  assert.match(judge({ "src/counter.js": copyOf(NAME, text) + "// mine\n" }).findings[0].message, /edited by hand/);
  assert.match(judge({ "src/counter.js": copyOf(NAME, "old\n") }).findings[0].message, /stale/);
});

test("the fixer brings a stale or edited copy back to the source, and a second run changes nothing", () => {
  const root = mkdtempSync(join(tmpdir(), "shared-"));
  mkdirSync(join(root, "src"));
  writeFileSync(join(root, "src/counter.js"), copyOf(NAME, "old\n"));
  const found = judge({ "src/counter.js": readFileSync(join(root, "src/counter.js"), "utf8") }).findings;
  assert.equal(fixSharedFiles(root, found).fixed, 1);
  assert.equal(readFileSync(join(root, "src/counter.js"), "utf8"), copyOf(NAME, text));
  assert.equal(fixSharedFiles(root, found).fixed, 0);
});
