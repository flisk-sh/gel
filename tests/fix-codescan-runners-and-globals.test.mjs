// Detection gaps the full autofix run of 2026-12-21 showed: global installs, a second install on one line, `yarn)` case labels,
// Yarn 2+ (no --ignore-scripts flag), unpinned runners of a package the repo depends on, and `npm install -g pkg@latest`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { addIgnoreScripts, addIgnoreScriptsAll, noInstallRunner, pinGlobalInstall, npmLatest, fixCodeScan } from "../lib/fix-codescan.mjs";
import { hitsFor as installHits } from "../guards/install-ignore-scripts/index.mjs";
import { hitsFor as globalHits } from "../guards/workflow-global-install/index.mjs";

test("every install on a line gets the flag, the fallback too", () => {
  assert.equal(addIgnoreScriptsAll("bun) bun install --ignore-scripts --frozen-lockfile || bun install ;;"), "bun) bun install --ignore-scripts --frozen-lockfile || bun install --ignore-scripts ;;");
});

test("a `yarn)` case label is not an install", () => {
  assert.equal(addIgnoreScripts("            yarn) corepack enable; yarn install --immutable ;;"), "            yarn) corepack enable; YARN_ENABLE_SCRIPTS=false yarn install --immutable ;;");
  assert.equal(addIgnoreScriptsAll("yarn) echo hi ;;"), null);
});

test("Yarn 2+ gets the env var, Yarn 1 the flag, and the guard accepts both", () => {
  const line = "      - run: yarn install --immutable || yarn install --frozen-lockfile";
  const fixed = addIgnoreScriptsAll(line);
  assert.equal(fixed, "      - run: YARN_ENABLE_SCRIPTS=false yarn install --immutable || yarn install --ignore-scripts --frozen-lockfile");
  assert.deepEqual(installHits(".github/workflows/ci.yml", `jobs:\n${fixed}\n`), []);
});

test("npx and bunx of a dependency run only what is installed", () => {
  const deps = new Set(["typescript", "vitest"]);
  assert.equal(noInstallRunner("      - run: bunx tsc --noEmit", "tsc", deps), "      - run: bunx --no-install tsc --noEmit");
  assert.equal(noInstallRunner("run: bun x --bun tsc --noEmit -p .", "tsc", deps), "run: bun x --no-install --bun tsc --noEmit -p .");
  assert.equal(noInstallRunner("run: bun x tsc --noEmit && bun x vitest run", "vitest", deps), "run: bun x tsc --noEmit && bun x --no-install vitest run");
  assert.equal(noInstallRunner("run: npx playwright test", "playwright", deps), null, "not a dependency: a person decides");
  assert.equal(noInstallRunner("run: npx tsc", "tsc", deps), "run: npx --no tsc");
});

test("a global install at @latest is pinned to what the registry serves", () => {
  const resolve = (n) => (n === "@flisk-sh/flisk" ? "1.4.80" : null);
  assert.equal(pinGlobalInstall("        run: npm install --global @flisk-sh/flisk@latest", "@flisk-sh/flisk@latest", resolve), "        run: npm install --global @flisk-sh/flisk@1.4.80");
  assert.equal(pinGlobalInstall("run: npm i -g flisk-x", "flisk-x", resolve), null, "no version known: left");
  assert.equal(npmLatest("x", () => ({ status: 1, stdout: "" })), null);
});

test("fixCodeScan closes both alerts of a global @latest install and the guard then passes", () => {
  const root = mkdtempSync(join(tmpdir(), "gelrun-"));
  mkdirSync(join(root, ".github/workflows"), { recursive: true });
  const wf = ".github/workflows/ci.yml";
  const text = "jobs:\n  a:\n    steps:\n      - run: npm install --global @flisk-sh/flisk@latest\n      - run: bun x tsc --noEmit\n";
  writeFileSync(join(root, wf), text);
  writeFileSync(join(root, "package.json"), JSON.stringify({ devDependencies: { typescript: "5.6.3" } }));
  const res = fixCodeScan("workflow-global-install", root, globalHits(wf, text), [wf, "package.json"], { resolve: () => "1.4.80" });
  assert.equal(res.unresolved.length, 0);
  const after = readFileSync(join(root, wf), "utf8");
  assert.match(after, /npm install --ignore-scripts --global @flisk-sh\/flisk@1\.4\.80/);
  assert.match(after, /bun x --no-install tsc/);
  assert.deepEqual(globalHits(wf, after), []);
});

test("install-ignore-scripts fixes an unpinned runner of a dependency, and leaves one it cannot vouch for", () => {
  const root = mkdtempSync(join(tmpdir(), "gelrun-"));
  mkdirSync(join(root, ".github/workflows"), { recursive: true });
  const wf = ".github/workflows/ci.yml";
  const text = "jobs:\n  a:\n    steps:\n      - run: bunx vitest run\n      - run: npx playwright test\n";
  writeFileSync(join(root, wf), text);
  writeFileSync(join(root, "package.json"), JSON.stringify({ devDependencies: { vitest: "5.1.2" } }));
  const res = fixCodeScan("install-ignore-scripts", root, installHits(wf, text), [wf, "package.json"]);
  assert.equal(res.fixed, 1);
  assert.equal(res.unresolved.length, 1);
  assert.match(readFileSync(join(root, wf), "utf8"), /bunx --no-install vitest run/);
});

test("a bin name maps to the package that ships it (biome is @biomejs/biome)", () => {
  assert.equal(noInstallRunner("run: bun x --bun biome check .", "biome", new Set(["@biomejs/biome"])), "run: bun x --no-install --bun biome check .");
});
