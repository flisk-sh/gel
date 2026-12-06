import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { GUARD_NAMES } from "../lib/guards.mjs";

const cli = fileURLToPath(new URL("../bin/gel.mjs", import.meta.url));

test("gel run distinguishes one named check from aggregate readiness", (t) => {
  const root = mkdtempSync(join(tmpdir(), "gel claim "));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, "docs"));
  const guards = Object.fromEntries(GUARD_NAMES.map((name) => [name, "off"]));
  guards["done-without-green"] = "block";
  writeFileSync(join(root, "docs", "gel.json"), JSON.stringify({ mode: "block", guards }));

  const ctx = join(root, "ctx.json");
  const checkRuns = [{ name: "SonarCloud Code Analysis", conclusion: "cancelled" }];
  const run = (claim) => {
    writeFileSync(ctx, JSON.stringify({ claim, checkRuns }));
    const result = spawnSync(process.execPath, [cli, "run", "--root", root, "--ctx", ctx], {
      encoding: "utf8",
      timeout: 10000,
    });
    assert.ifError(result.error);
    return result;
  };

  const named = run("The help test, packaged commands, typecheck and generated-output check are green.");
  assert.equal(named.status, 0, named.stdout + named.stderr);
  const aggregate = run("Checks are green.");
  assert.equal(aggregate.status, 1, aggregate.stdout + aggregate.stderr);
  assert.match(aggregate.stdout, /SonarCloud Code Analysis.*cancelled/);
});
