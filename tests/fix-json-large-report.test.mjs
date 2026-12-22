import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

test("gel fix --json writes the whole report to a pipe, also over 64 KB", () => {
  const root = mkdtempSync(join(tmpdir(), "gel-large-json-"));
  for (let i = 0; i < 300; i++) {
    const dir = join(root, `services/a-service-with-a-long-name-${i}`);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "Dockerfile"), "FROM scratch\nCOPY . .\nRUN bun install\n");
  }
  const r = spawnSync(process.execPath, [fileURLToPath(new URL("../bin/gel.mjs", import.meta.url)), "fix", "docker-hardening", "--root", root, "--repo", "o/r", "--json"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  assert.ok(r.stdout.length > 65_536, `only ${r.stdout.length} bytes`);
  assert.equal(JSON.parse(r.stdout).fixer, "docker-hardening");
});
