import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BIOME_ARGS, biomeRuns } from "../lib/fix-format.mjs";

test("fixed files under a biome config are formatted at the version package.json asks for", () => {
  const root = mkdtempSync(join(tmpdir(), "gel-fmt-"));
  mkdirSync(join(root, "pkg/src"), { recursive: true });
  writeFileSync(join(root, "pkg/biome.json"), "{}");
  writeFileSync(join(root, "pkg/package.json"), JSON.stringify({ devDependencies: { "@biomejs/biome": "^2.5.13" } }));
  assert.deepEqual(biomeRuns(root, ["pkg/src/a.ts", "Dockerfile", "other/b.ts"]), [{ cwd: join(root, "pkg"), version: "2.5.13", files: ["src/a.ts"] }]);
});

test("biome sorts the imports too, and changes no code by a lint rule", () => {
  // `format` leaves the imports as they are: flisk-tools#183 and flisk-template-launch#88 were red for one import line
  assert.equal(BIOME_ARGS[0], "check");
  assert.ok(BIOME_ARGS.includes("--write"));
  assert.ok(BIOME_ARGS.includes("--linter-enabled=false"));
});
