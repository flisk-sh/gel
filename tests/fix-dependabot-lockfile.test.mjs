import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { run } from "../guards/dependabot-lockfile/index.mjs";
import { fixDependabotLockfile } from "../lib/fix-dependabot-lockfile.mjs";
import { FIXERS, outsideOf } from "../lib/fixers.mjs";

const CFG = ".github/dependabot.yml";
function fix(updates, others) {
  const tree = { [CFG]: `# ours\nversion: 2\nupdates:\n${updates}`, ...others };
  const root = mkdtempSync(join(tmpdir(), "gel-dl-"));
  for (const [f, t] of Object.entries(tree)) { mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), t); }
  const read = (f) => (existsSync(join(root, f)) ? readFileSync(join(root, f), "utf8") : null);
  const files = Object.keys(tree), found = run({ files, read }).findings;
  const res = fixDependabotLockfile(root, found, files);
  return { found, res, before: tree[CFG], text: read(CFG), again: run({ files, read }).findings };
}

test("npm becomes bun, and every other word of the entry stays", () => {
  const { found, res, before, text, again } = fix('  - package-ecosystem: "npm" # ours\n    directory: "/"\n    schedule: { interval: weekly }\n  - package-ecosystem: npm\n    directory: /tools\n', { "bun.lock": "{}", "tools/package-lock.json": "{}" });
  assert.equal(found[0].line, 4);
  assert.deepEqual([res.files, res.fixed, res.unresolved, again], [[CFG], 1, [], []]);
  assert.equal(text, before.replace('"npm" # ours', '"bun" # ours'));
});

test("the key may stand below another one, and two folders with their own entry are both changed", () => {
  const { text, res } = fix("  - directory: /\n    package-ecosystem: npm\n  - directory: /web\n    package-ecosystem: 'npm'\n", { "bun.lock": "{}", "web/bun.lock": "{}" });
  assert.equal(res.fixed, 2);
  assert.match(text, /directory: \/\n {4}package-ecosystem: bun\n[\s\S]*package-ecosystem: 'bun'/);
});

test("it leaves for a person: a folder a bun entry reads, folders of both kinds, and a form it does not know", () => {
  for (const [updates, others, why] of [
    ["  - package-ecosystem: bun\n    directory: /\n  - package-ecosystem: npm\n    directory: /\n", {}, /take the npm entry out/],
    ["  - package-ecosystem: npm\n    directories:\n      - /\n      - /b\n", { "b/package-lock.json": "{}" }, /split it in two/],
    ["  - { package-ecosystem: npm, directory: / }\n", {}, /does not rewrite/],
  ]) {
    const { found, res, text, before } = fix(updates, { "bun.lock": "{}", ...others });
    assert.equal(found.length, 1, updates);
    assert.deepEqual([res.files, res.fixed, text], [[], 0, before]);
    assert.match(res.unresolved[0].why, why);
  }
});

test("a pull request that only touches the config finds the lockfile on disk; a config nobody can read is not judged", () => {
  const read = (f) => ({ [CFG]: "version: 2\nupdates:\n  - package-ecosystem: npm\n    directory: /\n", "bun.lock": "" })[f] ?? null;
  assert.equal(run({ files: [CFG], read }).findings.length, 1);
  assert.equal(run({ files: [CFG], read: (f) => (f === CFG ? "updates: &a [\n" : "") }).pass, true);
});

test("it changes Dependabot's file alone, and never in somebody's pull request", () => {
  assert.deepEqual(outsideOf("dependabot-lockfile", [CFG, "bun.lock", "package.json"]), ["bun.lock", "package.json"]);
  assert.equal(FIXERS["dependabot-lockfile"].inPr, false);
});
