import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { hitsFor } from "../guards/file-url-path/index.mjs";
import { fixFileUrlPath, useFilePath } from "../lib/fix-file-url-path.mjs";
import { outsideOf } from "../lib/fixers.mjs";

const fix = (t) => useFilePath(t, hitsFor("a.mjs", t).map((h) => h.line));

test("the script finds its file in a folder with a space only after the fix", () => {
  const dir = mkdtempSync(join(tmpdir(), "gel-url-")), root = join(dir, "my repo");
  try {
    mkdirSync(root);
    const file = "a.mjs", path = join(root, file);
    writeFileSync(path, 'import { existsSync } from "node:fs";\nconst self = new URL("a.mjs", import.meta.url).pathname;\nconsole.log(existsSync(self));\n');
    const said = () => execFileSync(process.execPath, [path], { encoding: "utf8" }).trim();
    assert.equal(said(), "false");
    const res = fixFileUrlPath(root, hitsFor(file, readFileSync(path, "utf8")));
    assert.deepEqual(res, { files: [file], fixed: 1, unresolved: [] });
    assert.equal(said(), "true");
    assert.deepEqual(hitsFor(file, readFileSync(path, "utf8")), []);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("every form is rewritten and the import follows the file's style", () => {
  assert.equal(fix("import path from 'path'\nconst d = path.dirname(new URL(import.meta.url).pathname)\nconst e = [new URL('..', import.meta.url)\n  .pathname, 1]\n").text,
    "import path from 'path'\nimport { fileURLToPath } from 'node:url'\nconst d = path.dirname(fileURLToPath(import.meta.url))\nconst e = [fileURLToPath(new URL('..', import.meta.url)), 1]\n");
  assert.equal(fix('import { pathToFileURL } from "node:url";\nf(new URL("x", import.meta.url).pathname);\n').text, 'import { pathToFileURL, fileURLToPath } from "node:url";\nf(fileURLToPath(new URL("x", import.meta.url)));\n');
});

test("an import below the code it serves, and a name already imported, are fine", () => {
  assert.equal(fix('const r = new URL("..", import.meta.url).pathname;\nimport { join } from "node:path";\n').text, 'const r = fileURLToPath(new URL("..", import.meta.url));\nimport { join } from "node:path";\nimport { fileURLToPath } from "node:url";\n');
  assert.equal(fix('import { fileURLToPath } from "url";\nconst r = new URL("..", import.meta.url).pathname;\n').text, 'import { fileURLToPath } from "url";\nconst r = fileURLToPath(new URL("..", import.meta.url));\n');
});

test("what it cannot prove is left as written", () => {
  for (const [t, why] of [
    ['import fs from "fs";\nconst a = new URL("x", import.meta.url).pathname.slice(1);\n', /goes on to change/],
    ['import fs from "fs";\nconst a = (name) => new URL(name, import.meta.url).pathname;\n', /from a variable/],
    ['import fs from "fs";\nconst a = `file://${new URL("x", import.meta.url).pathname}`;\n', /other URLs/],
    ['import fs from "fs";\nconst fileURLToPath = (u) => u;\nconst a = new URL("x", import.meta.url).pathname;\n', /something else/],
    ['import fs from "fs";\nconst a = new URL(new URL("x", import.meta.url).pathname, import.meta.url).pathname;\n', /inside another/],
    // ship#143: a folder named `team%23one` would become `team#one`, and the address ends at the `#`
    ['import fs from "fs";\nconst root = new URL("..", import.meta.url).pathname;\nopen(`file://${root}assets/og.html`);\n', /address is built from it/],
    ['import fs from "fs";\nconst root = new URL("..", import.meta.url).pathname;\nopen("file://" + root);\n', /address is built from it/],
  ]) {
    const res = fix(t);
    assert.equal(res.text, t);
    assert.match(res.left[0].why, why);
  }
});

test("a fixture in a string is no finding, and the fixer may change code files only", () => {
  const t = 'import fs from "fs";\nconst bad = `new URL("..", import.meta.url).pathname`;\n';
  assert.deepEqual([fix(t).text, fix(t).done], [t, 0]);
  assert.deepEqual(outsideOf("file-url-path", ["tests/a.test.mjs", "src/b.ts", "package.json"]), ["package.json"]);
});

test("another variable in a file: address does not hold a path back", () => {
  assert.equal(fix('import fs from "fs";\nconst root = new URL("..", import.meta.url).pathname;\nopen(`file://${rootUrl}a`, root);\n').done, 1);
});
