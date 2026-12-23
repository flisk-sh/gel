import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { run } from "../guards/dependabot-config/index.mjs";
import { placesFor, addEntries, newConfig, fixDependabot, MAX_DIRS } from "../lib/fix-dependabot.mjs";
import { FIXERS, outsideOf } from "../lib/fixers.mjs";
import { parseYaml } from "../lib/yaml-lite.mjs";

const CFG = ".github/dependabot.yml";
const repo = (files) => {
  const root = mkdtempSync(join(tmpdir(), "gel-dep-"));
  for (const [f, t] of Object.entries(files)) { mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), t); }
  return root;
};
const scan = (root, files) => run({ files, read: (f) => (existsSync(join(root, f)) ? readFileSync(join(root, f), "utf8") : null) }).findings;
const fix = (tree) => {
  const root = repo(tree), files = Object.keys(tree);
  const res = fixDependabot(root, scan(root, files), files);
  const all = [...new Set([...files, ...res.files])];
  return { root, res, all, text: existsSync(join(root, CFG)) ? readFileSync(join(root, CFG), "utf8") : null };
};
const WF = ".github/workflows/ci.yml";

test("writes a config that satisfies the guard, and a second run changes nothing", () => {
  const { root, res, all, text } = fix({ [WF]: "on: push\n", "package.json": "{}", "bun.lock": "", "api/Dockerfile": "FROM x\n" });
  assert.deepEqual(res.files, [CFG]);
  assert.deepEqual(parseYaml(text).updates.map((u) => [u["package-ecosystem"], u.directory]), [["bun", "/"], ["docker", "/api"], ["github-actions", "/"]]);
  assert.deepEqual(scan(root, all), []);
  assert.deepEqual(fixDependabot(root, scan(root, all), all).files, []);
  assert.equal(readFileSync(join(root, CFG), "utf8"), text);
});

test("a new entry is quiet, and leaves the GEL pins to GEL", () => {
  const [actions] = parseYaml(newConfig([{ eco: "github-actions", dirs: [""] }])).updates;
  assert.equal(actions.schedule.interval, "monthly");
  assert.equal(actions["open-pull-requests-limit"], 1);
  assert.deepEqual(actions.ignore.map((i) => i["dependency-name"]), ["*", "flisk-sh/gel*"]);
});

test("a workspace member belongs to the lockfile above it; a folder with none above it stands alone", () => {
  assert.deepEqual(placesFor("npm", ["package.json", "bun.lock", "web/package.json", "tools/package.json", "tools/package-lock.json"]), [{ eco: "bun", dirs: [""] }, { eco: "npm", dirs: ["tools"] }]);
  assert.deepEqual(placesFor("npm", ["a/package.json", "a/bun.lock", "ab/package.json"]), [{ eco: "bun", dirs: ["a"] }, { eco: "npm", dirs: ["ab"] }]);
  assert.deepEqual(placesFor("pip", ["svc/pyproject.toml", "svc/uv.lock"]), [{ eco: "uv", dirs: ["svc"] }]);
});

test("composite actions are named by their folder", () => {
  assert.deepEqual(placesFor("github-actions", [WF, ".github/actions/token/action.yml"]), [{ eco: "github-actions", dirs: ["", ".github/actions/token"] }]);
});

test("adds only what an existing config lacks and keeps every line a person wrote", () => {
  const mine = `# ours\nversion: 2\nupdates:\n    # weekly on purpose\n    - package-ecosystem: npm\n      directory: /\n      schedule:\n          interval: weekly\n\nregistries: {}\n`;
  const out = addEntries(mine, [{ eco: "docker", dirs: [""] }]);
  assert.deepEqual(parseYaml(out).updates.map((u) => u["package-ecosystem"]), ["npm", "docker"]);
  const kept = out.split("\n");
  for (const l of mine.split("\n")) assert.ok(kept.includes(l), l);
  assert.match(out, /interval: weekly\n {4}- package-ecosystem: "docker"/);
});

test("GitHub's starter file with no ecosystem filled in is replaced: Dependabot rejects it whole", () => {
  const starter = 'version: 2\nupdates:\n  - package-ecosystem: "" # See documentation for possible values\n    directory: "/"\n    schedule:\n      interval: "weekly"\n';
  assert.equal(addEntries(starter, [{ eco: "npm", dirs: [""] }]), newConfig([{ eco: "npm", dirs: [""] }]));
});

test("refuses what it does not know and writes nothing", () => {
  const p = [{ eco: "docker", dirs: [""] }];
  for (const t of ["version: 1\nupdates:\n  - package-ecosystem: npm\n", "version: 2\nupdates: [{package-ecosystem: npm}]\n", "version: 2\nupdates:\n  - &a\n    package-ecosystem: npm\n",
    'version: 2\nupdates:\n  - package-ecosystem: npm\n  - package-ecosystem: ""\n', "version: 2\r\nupdates:\r\n  - package-ecosystem: npm\r\n"]) assert.match(addEntries(t, p), /^!/, t);
  assert.match(placesFor("docker", Array.from({ length: MAX_DIRS + 1 }, (_, i) => `s${i}/Dockerfile`)), /more than 20/);
  const { res, text } = fix({ "package.json": "{}", "bun.lockb": "" });
  assert.equal(text, null);
  assert.deepEqual(res.files, []);
  assert.match(res.unresolved[0].why, /bun\.lockb/);
});

test("an entry pointed at a workspace member is a person's: reported, not moved", () => {
  const cfg = "version: 2\nupdates:\n  - package-ecosystem: npm\n    directory: /web\n    schedule:\n      interval: weekly\n";
  const { res, text } = fix({ [CFG]: cfg, "package.json": "{}", "package-lock.json": "{}", "web/package.json": "{}" });
  assert.deepEqual(res.files, []);
  assert.equal(text, cfg);
  assert.match(res.unresolved[0].why, /no lockfile/);
});

test("may touch only Dependabot's file, and never runs on a pull request", () => {
  assert.deepEqual(outsideOf("dependabot-config", [CFG, ".github/workflows/ci.yml"]), [".github/workflows/ci.yml"]);
  assert.equal(FIXERS["dependabot-config"].inPr, false);
});

test("gel fix sees the file the fixer created and calls the result better", () => {
  const root = repo({ [WF]: "on: push\npermissions: {}\njobs:\n  a:\n    permissions: {}\n    timeout-minutes: 5\n    runs-on: x\n    steps: []\n" });
  const git = (...a) => execFileSync("git", ["-C", root, ...a], { stdio: "ignore" }); // NOSONAR S4036: test
  git("init", "-q"); git("add", "-A");
  const out = JSON.parse(execFileSync(process.execPath, [fileURLToPath(new URL("../bin/gel.mjs", import.meta.url)), "fix", "dependabot-config", "--root", root, "--repo", "o/r", "--json"], { encoding: "utf8" }));
  assert.equal(out.better, true);
  assert.deepEqual([out.before["dependabot-config"], out.after["dependabot-config"], out.worse], [1, 0, []]);
});
