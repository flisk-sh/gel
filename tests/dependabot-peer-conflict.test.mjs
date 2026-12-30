// 2026-12-30: flisk-template-analog asked for rollup 5 while @angular/build takes rollup 4, so `npm update` ended with ERESOLVE for any
// package. That one repository turned the Dependabot job and the batch red in every run.
import { test } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "gel-peer-"));
const npm = join(dir, "npm");
writeFileSync(npm, `#!${process.execPath}\nprocess.stderr.write("npm error code " + require("node:fs").readFileSync("why", "utf8") + "\\n"); process.exit(1);\n`);
chmodSync(npm, 0o755);
process.env.NPM_BIN = npm;
const { fixRepo } = await import("../lib/dependabot-fix.mjs");

const group = { kind: "lock", dir: ".", lockPath: "package-lock.json", packages: new Map([["tar", "8.5.0"]]) };
async function update(why) {
  writeFileSync(join(dir, "why"), why);
  writeFileSync(join(dir, "package-lock.json"), JSON.stringify({ lockfileVersion: 3, packages: { "node_modules/tar": { version: "8.0.0" } } }));
  const blocked = [];
  const r = await fixRepo(dir, [group], (name, path, reason) => blocked.push([name, path, reason]));
  return { ...r, blocked };
}

test("a repository whose dependencies npm cannot resolve has its alert listed, and nothing else fails", { skip: process.platform === "win32" }, async () => {
  const r = await update("ERESOLVE");
  assert.deepEqual(r.changed, []);
  assert.equal(r.blocked.length, 1);
  assert.match(r.blocked[0][2], /ERESOLVE/);
});

test("any other failure of npm still fails the run", { skip: process.platform === "win32" }, async () => {
  await assert.rejects(update("ECONNRESET"), /Command failed/);
});

test.after(() => rmSync(dir, { recursive: true, force: true }));
