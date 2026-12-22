// flisk-sh/.github ended with `YARN_ENABLE_SCRIPTS=false YARN_ENABLE_SCRIPTS=false yarn install`: a line with two installs has two
// findings, and the second edit did not see the env var the first had put in front of the command.
import { test } from "node:test";
import assert from "node:assert/strict";
import { addIgnoreScripts, addIgnoreScriptsAll, fixCodeScan } from "../lib/fix-codescan.mjs";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("an install that already runs with YARN_ENABLE_SCRIPTS=false is left alone", () => {
  assert.equal(addIgnoreScripts("YARN_ENABLE_SCRIPTS=false yarn install --immutable"), null);
  assert.equal(addIgnoreScriptsAll("      - run: YARN_ENABLE_SCRIPTS=false yarn install --immutable"), null);
});

test("two findings on one line edit it once each", () => {
  const root = mkdtempSync(join(tmpdir(), "gelyarn-"));
  mkdirSync(join(root, ".github/workflows"), { recursive: true });
  const wf = ".github/workflows/ci.yml";
  writeFileSync(join(root, wf), "jobs:\n  a:\n    steps:\n      - run: yarn install --immutable || yarn install --frozen-lockfile\n");
  const finding = { file: wf, line: 4, message: "install runs dependency scripts, add --ignore-scripts (S6505): yarn install" };
  fixCodeScan("install-ignore-scripts", root, [finding, { ...finding }], [wf]);
  const after = readFileSync(join(root, wf), "utf8");
  assert.equal((after.match(/YARN_ENABLE_SCRIPTS=false/g) ?? []).length, 1);
  assert.equal((after.match(/--ignore-scripts/g) ?? []).length, 1);
});
