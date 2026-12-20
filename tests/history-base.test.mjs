// A pull request's own commits are not the past of the files it changes: history stops at the base.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { collectHistory } from "../lib/history.mjs";

test("collectHistory with a base leaves out the pull request's own commits", () => {
  const d = mkdtempSync(join(tmpdir(), "hb-"));
  const git = (...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...a], { cwd: d, encoding: "utf8" });
  const commit = (v, subject) => { writeFileSync(join(d, "a.mjs"), v); git("add", "-A"); git("commit", "-q", "-m", subject); };
  git("init", "-q");
  commit("1", "feat: add a");
  const base = git("rev-parse", "HEAD").trim();
  commit("2", "fix: first try");
  commit("3", "fix: second try");
  assert.deepEqual([collectHistory(d, { base }).commits, collectHistory(d, { base }).files["a.mjs"].fixes], [1, 0]);
  assert.equal(collectHistory(d).files["a.mjs"].fixes, 2);
});
