import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, win32 } from "node:path";
import { hitsFor } from "../guards/path-split/index.mjs";
import { fixPathSplit, splitEither } from "../lib/fix-path-split.mjs";
import { FIXERS } from "../lib/fixers.mjs";

const cutAt = (code) => new RegExp(code.match(/split\(\/(.+)\/\)/)[1]);

test("the repaired split gives the last part of a Windows path and of a POSIX one", () => {
  const before = 'import { tmpdir } from "node:os";\nconst last = tmpdir().split("/").pop();\n';
  const after = splitEither(before, [2]).text;
  const windows = win32.join("C:\\Users\\ann", "pod-1");
  assert.equal(windows.split("/").pop(), windows);
  assert.equal(windows.split(cutAt(after)).pop(), "pod-1");
  assert.equal("/tmp/pod-1".split(cutAt(after)).pop(), "/tmp/pod-1".split("/").pop());
});

test("the fixer repairs the file, the repaired file runs, and a second run changes nothing", () => {
  const root = mkdtempSync(join(tmpdir(), "gel-split-"));
  try {
    const file = "a.mjs", path = join(root, file);
    writeFileSync(path, 'import { join } from "node:path";\nconst dir = join("a", "b c");\nconsole.log(dir.split("/").pop());\n');
    const res = fixPathSplit(root, hitsFor(file, readFileSync(path, "utf8")));
    assert.deepEqual([res.files, res.fixed, res.unresolved], [[file], 1, []]);
    assert.equal(execFileSync(process.execPath, [path], { encoding: "utf8" }), "b c\n");
    assert.deepEqual(hitsFor(file, readFileSync(path, "utf8")), []);
    assert.equal(fixPathSplit(root, [{ file, line: 3 }]).fixed, 0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("what is not the system's path is not touched", () => {
  const text = 'const [owner, repo] = process.env.GITHUB_REPOSITORY.split("/");\n';
  assert.deepEqual(hitsFor("a.mjs", text), []);
  assert.equal(splitEither(text, [1]).done, 0);
});

test("its pull requests merge themselves and reach only code", () => {
  const f = FIXERS["path-split"];
  assert.deepEqual([f.autoMerge, f.checked, f.allowed("test/a.test.ts"), f.allowed("index.html")], [true, true, true, false]);
});
