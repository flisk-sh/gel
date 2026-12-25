import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { blobAt, stageFix } from "../lib/fix-commit.mjs";

test("a fix that changes, adds and deletes files is one commit, also when the deletion is staged already", () => {
  const dir = mkdtempSync(join(tmpdir(), "gel-stage-"));
  const git = (...a) => execFileSync("/usr/bin/git", ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@example.com", ...a], { encoding: "utf8" });
  const write = (f, t) => writeFileSync(join(dir, f), t);
  try {
    git("init", "-q");
    for (const f of ["keep.yml", "pin.json", "README.md", "other.txt"]) write(f, "a\n");
    git("add", "-A"); git("commit", "-qm", "one");
    write("keep.yml", "b\n"); write("new.txt", "n\n"); write("other.txt", "not part of the fix\n");
    for (const f of ["pin.json", "README.md"]) rmSync(join(dir, f));
    git("add", "-N", "--", "keep.yml", "new.txt", "README.md"); // what `gel fix` does (bin/gel.mjs)
    const files = ["README.md", "keep.yml", "new.txt", "pin.json"];
    stageFix(git, dir, files);
    git("commit", "-qm", "two");
    assert.equal(git("diff", "--name-status", "--no-renames", "HEAD^", "HEAD"), "D\tREADME.md\nM\tkeep.yml\nA\tnew.txt\nD\tpin.json\n");
    assert.deepEqual(files.map((f) => blobAt(git, "HEAD", f) === null), [true, false, false, true]);
    assert.notEqual(blobAt(git, "HEAD^", "README.md"), null);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
