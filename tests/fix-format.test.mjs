import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { biomeRuns } from "../lib/fix-format.mjs";

test("fixed files under a biome config are formatted at the version package.json asks for", () => {
  const root = mkdtempSync(join(tmpdir(), "gel-fmt-"));
  mkdirSync(join(root, "pkg/src"), { recursive: true });
  writeFileSync(join(root, "pkg/biome.json"), "{}");
  writeFileSync(join(root, "pkg/package.json"), JSON.stringify({ devDependencies: { "@biomejs/biome": "^2.5.13" } }));
  assert.deepEqual(biomeRuns(root, ["pkg/src/a.ts", "Dockerfile", "other/b.ts"]), [{ cwd: join(root, "pkg"), version: "2.5.13", files: ["src/a.ts"] }]);
});
