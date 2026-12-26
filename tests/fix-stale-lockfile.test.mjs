import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { drift, run, staleIn } from "../guards/stale-lockfile/index.mjs";
import { fixStaleLockfile } from "../lib/fix-stale-lockfile.mjs";
import { FIXERS, outsideOf } from "../lib/fixers.mjs";

const lock = (workspaces, lockfileVersion = 1) => `${JSON.stringify({ lockfileVersion, workspaces, packages: {} }, null, 2)}\n`;
const pkg = (name, dependencies, more = {}) => JSON.stringify({ name, dependencies, ...more });

/** Runs `use(root, read)` on a folder with these files. */
function on(files, use) {
  const root = mkdtempSync(join(tmpdir(), "gel-stale-"));
  try {
    for (const [f, text] of Object.entries(files)) { mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), text); }
    const read = (f) => (existsSync(join(root, f)) ? readFileSync(join(root, f), "utf8") : null);
    return use(root, read, run({ files: Object.keys(files), read }).findings);
  } finally { rmSync(root, { recursive: true, force: true }); }
}
// stands in for Bun: writes the lockfile of the package.json in that folder, and remembers where it ran
const bun = (ran = [], version = 1) => (dir) => {
  const p = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
  ran.push(dir);
  writeFileSync(join(dir, "bun.lock"), lock({ "": { name: p.name, dependencies: p.dependencies } }, version));
  return true;
};

test("a lockfile behind package.json is written again and the finding is gone", () => {
  on({ "package.json": pkg("a", { hono: "^5.0.3" }), "bun.lock": lock({ "": { name: "a", dependencies: { hono: "^4.6.16", ms: "2" } } }) }, (root, read, findings) => {
    assert.equal(findings.length, 1);
    assert.match(findings[0].message, /hono is \^5\.0\.3, the lockfile has \^4\.6\.16; ms is gone from package\.json/);
    const ran = [];
    assert.deepEqual(fixStaleLockfile(root, findings, [], bun(ran)), { files: ["bun.lock"], fixed: 1, unresolved: [] });
    assert.deepEqual(ran, [root]);
    assert.deepEqual(staleIn("bun.lock", read), []);
  });
});

const member = (deps) => ({
  "package.json": pkg("r", {}, { workspaces: ["svc/*"] }), "bun.lock": lock({ "": { name: "r" }, "svc/api": { name: "api", dependencies: deps } }),
  "svc/api/package.json": pkg("api", deps), "svc/api/bun.lock": lock({ "": { name: "api" } }),
});

test("a workspace member with its own lockfile is written outside the workspace; the root's lockfile stays", () => {
  on(member({ hono: "^5.0.3" }), (root, read, findings) => {
    assert.deepEqual(findings.map((f) => f.file), ["svc/api/bun.lock"]);
    const ran = [], rootLock = read("bun.lock");
    assert.deepEqual(fixStaleLockfile(root, findings, [], bun(ran)).files, ["svc/api/bun.lock"]);
    assert.ok(!ran[0].startsWith(root), "Bun ran in a copy");
    assert.ok(!existsSync(ran[0]), "the copy is gone");
    assert.equal(read("bun.lock"), rootLock);
  });
});

test("what it cannot do safely leaves the lockfile byte for byte", () => {
  const files = { "package.json": pkg("a", { hono: "5" }), "bun.lock": lock({ "": { name: "a" } }) };
  for (const [tree, sync, why] of [
    [files, () => false, /could not write/],
    [files, () => true, /still differs/],
    [files, bun([], 2), /newer format/],
    [member({ shared: "workspace:*" }), () => assert.fail("Bun must not run"), /comes from the workspace/],
    // a plain range on a package of this repository: the registry may have a stranger's package of that name
    [{ ...member({ shared: "^1.0.0" }), "svc/shared/package.json": pkg("shared", {}) }, () => assert.fail("Bun must not run"), /shared comes from the workspace/],
    [files, (dir) => { unlinkSync(join(dir, "bun.lock")); return true; }, /asks for no packages/],
    [member({ hono: "5" }), (dir) => { unlinkSync(join(dir, "bun.lock")); return true; }, /asks for no packages/],
  ]) on(tree, (root, read, findings) => {
    const own = findings.filter((f) => f.file !== "bun.lock" || findings.length === 1), { file } = own[0], before = read(file);
    const res = fixStaleLockfile(root, own, Object.keys(tree), sync);
    assert.deepEqual([res.files, res.fixed, read(file)], [[], 0, before]);
    assert.match(res.unresolved[0].why, why);
  });
});

test("a pull request that changes package.json alone is caught, also one folder down", () => {
  const files = { "package.json": pkg("r", {}, { workspaces: ["web"] }), "web/package.json": pkg("web", { ms: "2" }), "bun.lock": lock({ "": { name: "r" }, web: { name: "web" } }) };
  assert.deepEqual(run({ files: ["web/package.json"], read: (f) => files[f] ?? null }).findings.map((f) => [f.file, f.message.includes("web: ms 2 is not in the lockfile")]), [["bun.lock", true]]);
  assert.equal(run({ files: ["README.md"], read: (f) => files[f] ?? null }).pass, true);
});

test("a package that is optional too is no drift, as Bun lists it", () => {
  const both = { name: "a", dependencies: { ms: "2" }, optionalDependencies: { ms: "2" } };
  assert.deepEqual(drift(both, { optionalDependencies: { ms: "2" } }), []);
  assert.deepEqual(drift(both, { dependencies: { ms: "2" }, optionalDependencies: { ms: "2" } }), []);
  assert.deepEqual(drift(both, {}), ["ms 2 is not in the lockfile"]);
});

test("a file it cannot read is no finding", () => {
  for (const files of [{ "bun.lock": "{", "package.json": "{}" }, { "bun.lock": lock({ "": {} }) }, { "bun.lock": lock({ "": {}, "../x": {} }), "package.json": "{}", "../x/package.json": pkg("x", { ms: "2" }) }]) assert.equal(run({ files: Object.keys(files), read: (f) => files[f] ?? null }).pass, true);
});

test("it may change bun.lock only, and stays out of pull requests", () => {
  assert.deepEqual(outsideOf("stale-lockfile", ["a/bun.lock", "a/package.json", "package-lock.json"]), ["a/package.json", "package-lock.json"]);
  assert.equal(FIXERS["stale-lockfile"].inPr, false);
});
