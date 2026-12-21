// flisk-sh/gel#439: the alarm says to set the guard "off" for a template that is not deployed. A scan leaves such a guard out, the
// loop read that as a crashed fixer, and the alarm stayed open.
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { findingCounts, stuckReasons } from "../lib/stuck.mjs";

const GEL = fileURLToPath(new URL("../bin/gel.mjs", import.meta.url));
const GIT = "/usr/bin/git";

test("a guard left out of the scan has 0 findings, a crash has none known", () => {
  assert.deepEqual(findingCounts({ before: { "secret-scan": 0 }, after: { "secret-scan": 0 } }, "mcp-server"), { b: 0, a: 0 });
  assert.deepEqual(findingCounts({ before: { "mcp-server": 2 }, after: { "mcp-server": 1 } }, "mcp-server"), { b: 2, a: 1 });
  assert.deepEqual(findingCounts({}, "mcp-server"), { b: undefined, a: undefined });
});

test("the real fixer in a repo with mcp-server off: nothing found, so the loop may close the alarm", () => {
  const dir = mkdtempSync(join(tmpdir(), "gel-off-"));
  try {
    mkdirSync(join(dir, "docs"));
    writeFileSync(join(dir, "docs/gel.json"), JSON.stringify({ guards: { "mcp-server": "off" } }));
    execFileSync(GIT, ["-C", dir, "init", "-q"]);
    execFileSync(GIT, ["-C", dir, "add", "."]);
    let out;
    try { out = execFileSync(process.execPath, [GEL, "fix", "mcp-server", "--root", dir, "--json"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }); }
    catch (e) { out = e.stdout; } // exit 1: nothing got better
    const report = JSON.parse(out);
    assert.equal(report.before["mcp-server"], undefined);
    assert.equal(findingCounts(report, "mcp-server").b, 0);
    assert.deepEqual(stuckReasons(report), []);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
