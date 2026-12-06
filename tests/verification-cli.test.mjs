import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const cli = fileURLToPath(new URL("../bin/gel.mjs", import.meta.url));

test("the CLI verifies a committed change and runs a benchmark from a checkout path with spaces", (t) => {
  const root = mkdtempSync(join(tmpdir(), "gel verification "));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const git = (...args) => execFileSync("git", [
    "-c", "user.name=GEL fixture", "-c", "user.email=fixture@example.test",
    "-c", "commit.gpgsign=false", "-c", "core.autocrlf=false", ...args,
  ], { cwd: root, encoding: "utf8" }).trim();
  mkdirSync(join(root, "src"));
  mkdirSync(join(root, "docs"));
  writeFileSync(join(root, "docs", "gel.json"), JSON.stringify({
    verify: { test: "node test-price.mjs", source: ["src/**"] },
    perf_budget: { command: 'node -e "console.log(2.5)"', runs: 2 },
  }));
  writeFileSync(join(root, "test-price.mjs"), [
    'import assert from "node:assert/strict";',
    'import { price } from "./src/price.mjs";',
    "assert.equal(price(2), 6);",
  ].join("\n"));
  const source = join(root, "src", "price.mjs");
  writeFileSync(source, "export const price = (n) => n * 2;\n");
  git("init", "-q", "-b", "main");
  git("add", "-A");
  git("commit", "-qm", "base");
  const base = git("rev-parse", "HEAD");
  const changed = "export const price = (n) => n * 3;\n";
  writeFileSync(source, changed);
  git("add", "-A");
  git("commit", "-qm", "change");

  const run = (command, ...args) => JSON.parse(execFileSync(process.execPath, [
    cli, command, "--root", root, ...args,
  ], { encoding: "utf8", stdio: "pipe", timeout: 15000 }));
  const verify = run("verify", "--base", base);
  assert.equal(verify.test.exit, 0, JSON.stringify(verify));
  assert.deepEqual(verify.revert, [{ file: "src/price.mjs", caught: true }]);
  assert.equal(readFileSync(source, "utf8"), changed);
  assert.equal(git("status", "--porcelain"), "");

  const perf = run("perf");
  assert.equal(perf.exit, 0, JSON.stringify(perf));
  assert.equal(perf.value, 2.5);
  assert.deepEqual(perf.runs, [2.5, 2.5]);
});
