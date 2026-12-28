// A fixer may create a file (vite-client-types). On a pull request that does not touch it, fix-pr has to take it back out:
// `git checkout HEAD -- <file>` fails for a file HEAD does not have, and the whole run with it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

test("a file a fixer created outside the pull request is removed, not a crash", () => {
  const root = mkdtempSync(join(tmpdir(), "gel-pr-new-"));
  const git = (...a) => execFileSync("git", ["-C", root, "-c", "user.name=t", "-c", "user.email=t@example.com", ...a], { encoding: "utf8" }).trim(); // NOSONAR S4036: test
  git("init", "-q", "-b", "main");
  mkdirSync(join(root, "src"));
  writeFileSync(join(root, "package.json"), '{"private":true,"devDependencies":{"vite":"^6.0.0"}}');
  writeFileSync(join(root, "index.html"), "x");
  writeFileSync(join(root, "src/main.ts"), "export {};\n");
  git("add", "-A"); git("commit", "-qm", "base");
  const base = git("rev-parse", "HEAD");
  writeFileSync(join(root, "notes.md"), "hi\n");
  git("add", "-A"); git("commit", "-qm", "pr");
  const out = execFileSync(process.execPath, [fileURLToPath(new URL("../scripts/fix-pr.mjs", import.meta.url)), "--base", base, "--repo", "o/r", "--branch", "main", "--dry-run"], { cwd: root, encoding: "utf8", env: { ...process.env, GEL_CONFIG: '{"preset":"all"}' } });
  assert.match(out, /left alone src\/vite-env\.d\.ts/);
  assert.equal(existsSync(join(root, "src/vite-env.d.ts")), false);
  assert.equal(git("status", "--porcelain"), "");
});
