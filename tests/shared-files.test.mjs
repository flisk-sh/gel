import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { run } from "../house/flisk/shared-files/index.mjs";
import { SHARED } from "../house/flisk/shared-files/manifest.mjs";
import { sources, copyOf, manifest, fixSharedFiles, copyPaths, refreshedCopy } from "../lib/shared-files.mjs";

const NAME = "mcp-count/counter.js";
const text = sources()[NAME];
const judge = (files) => run({ files: Object.keys(files), read: (f) => files[f] ?? null });

test("manifest.mjs matches templates/shared (node scripts/sync-shared-files.mjs --write)", () => {
  assert.equal(readFileSync(new URL("../house/flisk/shared-files/manifest.mjs", import.meta.url), "utf8"), manifest());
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

test("the bump job finds a copy by its file name and refreshes only a marked, behind copy", () => {
  const all = sources();
  assert.deepEqual(copyPaths(["src/counter.js", "services/app/web/src/counter.js", "src/other.js", "node_modules/x/counter.js", "dist/counter.js"], all), ["src/counter.js", "services/app/web/src/counter.js"]);
  assert.equal(refreshedCopy(copyOf(NAME, text), all), null, "a current copy is left alone");
  assert.equal(refreshedCopy("export const x = 1;\n", all), null, "a file with no marker is not a copy");
  assert.equal(refreshedCopy("// gel:shared nothing/here.js 00000000\n", all), null, "an unknown source is not touched");
  assert.equal(refreshedCopy(copyOf(NAME, "old\n"), all), copyOf(NAME, text), "a copy of an older source becomes the current one");
  assert.equal(refreshedCopy(copyOf(NAME, text) + "// edited\n", all), copyOf(NAME, text), "a hand edit is replaced by the source");
});
