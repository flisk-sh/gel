import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

test("the report of a run says how many rows of a menu it could not read", () => {
  const dir = mkdtempSync(join(tmpdir(), "gel-menu-"));
  try {
    mkdirSync(join(dir, "kit"));
    writeFileSync(join(dir, "kit/KIT"), "1\n");
    writeFileSync(join(dir, "portal.config.tsx"), "export default definePortal({name: 'Shop', picture: 'ship', menu: [{items: [{label: t('home'), to: '/', picture: 'stack', icon: A}]}], screens: [{path: '/'}]});\n");
    spawnSync("git", ["init", "-q", dir]);
    spawnSync("git", ["-C", dir, "add", "-A"]);
    const env = { ...process.env, GITHUB_REPOSITORY: "flisk-sh/sample", GITHUB_STEP_SUMMARY: "", GITHUB_OUTPUT: "", GITHUB_ACTIONS: "" };
    const { stdout } = spawnSync(process.execPath, [fileURLToPath(new URL("../bin/gel.mjs", import.meta.url)), "run", "--root", dir], { encoding: "utf8", env });
    assert.match(stdout, /`menu-rows`: 1 menu row not read/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
