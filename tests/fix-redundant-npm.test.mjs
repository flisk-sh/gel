import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { dropEntry, fixRedundantNpm } from "../lib/fix-redundant-npm.mjs";
import { hitsFor, nodeHasOidcNpm, npmDiffers, run } from "../guards/redundant-npm-install/index.mjs";
import { outsideOf, FIXERS } from "../lib/fixers.mjs";

const WF = ".github/workflows/release.yml", DEP = ".github/dependabot.yml", DIR = ".github/npm-cli";
const flow = (step) => `on: push\njobs:\n  publish:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/setup-node@v7\n        with:\n          node-version: 24.22.3\n\n${step}      - name: Publish\n        run: |\n          npm pack\n          npm publish x.tgz --provenance\n`;
const PIN = `      - name: Update npm for trusted publishing\n        # the version comes from ${DIR}/package.json\n        run: node scripts/install-global.mjs "npm@$(node -p "require('./${DIR}/package.json').dependencies.npm")" # pinned\n\n`;
const dependabot = `version: 2\nupdates:\n  - package-ecosystem: bun\n    directory: /\n    schedule:\n      interval: weekly\n  - package-ecosystem: npm\n    directory: /${DIR}\n    schedule:\n      interval: weekly\n`;
const base = {
  [WF]: flow(PIN), [DEP]: dependabot,
  [`${DIR}/package.json`]: '{"private":true,"dependencies":{"npm":"12.2.3"}}', [`${DIR}/package-lock.json`]: "{}", [`${DIR}/README.md`]: "# pin\n",
  ".gitignore": `!${DIR}/package-lock.json\n`,
  ".github/trivyignore": `# pinned in ${DIR}/package-lock.json\n`,
};
function repo(over = {}) {
  const tree = { ...base, ...over }, root = mkdtempSync(join(tmpdir(), "gel-npm-"));
  for (const [f, t] of Object.entries(tree)) { mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), t); }
  const files = Object.keys(tree), read = (f) => (existsSync(join(root, f)) ? readFileSync(join(root, f), "utf8") : null);
  return { read, res: fixRedundantNpm(root, run({ files, read }).findings, files) };
}

test("takes out the step, the folder with only the pin and its Dependabot entry", () => {
  const { read, res } = repo();
  assert.equal(read(WF), flow(""));
  assert.equal(read(DEP), dependabot.split("  - package-ecosystem: npm")[0]);
  assert.equal(read(`${DIR}/package-lock.json`), null);
  assert.deepEqual([res.fixed, res.unresolved, outsideOf("redundant-npm-install", res.files)], [1, [], []]);
  assert.equal(FIXERS["redundant-npm-install"].inPr, false);
});

test("the comment above a plain install goes with it, another comment stays", () => {
  const step = "      - name: Update npm for trusted publishing\n        run: npm install --ignore-scripts --global npm@12.2.0\n\n";
  assert.equal(repo({ [WF]: flow(`      # Trusted publishing needs npm 11.5.1.\n${step}`) }).read(WF), flow(""));
  assert.equal(repo({ [WF]: flow(`      # keep me\n${step}`) }).read(WF), flow("      # keep me\n\n"));
});

test("the pin stays when something else reads it, or the folder holds more", () => {
  for (const [why, over] of [
    [/still reads/, { "scripts/x.mjs": `read("${DIR}/package.json")\n` }],
    [/more than the pin/, { [`${DIR}/tool.mjs`]: "x\n" }],
    [/more than the npm pin/, { [`${DIR}/package.json`]: '{"dependencies":{"npm":"12.2.3","tar":"8.0.0"}}' }],
    [/does not rewrite/, { [DEP]: dependabot.replace(`directory: /${DIR}`, `directories: ["/${DIR}", "/b"]`) }],
  ]) {
    const { read, res } = repo(over);
    assert.match(res.unresolved[0]?.why ?? "nothing reported", why);
    assert.equal(read(WF), flow(""));
    assert.equal(read(DEP), over[DEP] ?? dependabot);
    assert.notEqual(read(`${DIR}/package.json`), null);
  }
});

test("only Node versions that ship npm 11.5.1 count", () => {
  for (const v of ["24", 24, "24.x", "24.5.0", "v24.22.3", "26.1.0"]) assert.equal(nodeHasOidcNpm(v), true, String(v));
  for (const v of ["22", "22.24.0", "23.11.1", "24.4.1", "lts/*", "${{ matrix.node }}", undefined]) assert.equal(nodeHasOidcNpm(v), false, String(v));
});

test("an npm command that npm 11 and 12 do not run alike keeps the step", () => {
  assert.equal(npmDiffers('if npm view "a@1" version >/dev/null; then\n  npm publish "$T" --provenance\nfi\necho "npm notes"\n# npm dist-tag'), null);
  assert.equal(npmDiffers("npm pack \\\n  --json > x"), "npm pack --json");
  assert.equal(npmDiffers('T="$(npm pack --json)"'), "npm pack --json");
  assert.equal(npmDiffers("npm dist-tag add a@1 next"), "npm dist-tag");
  assert.equal(npmDiffers('gh pr create --body "published to npm and GitHub"'), null, "prose is not a command");
  assert.equal(npmDiffers('npm "$cmd" x'), "npm $cmd");
  assert.equal(npmDiffers("npm --json pack"), "npm --json");
});

test("setup-node of another job says nothing about this one", () => {
  const t = flow(PIN);
  assert.equal(hitsFor(WF, t).length, 1);
  const moved = t.replace("  publish:\n", "  first:\n    runs-on: x\n    steps:\n      - uses: actions/setup-node@v7\n        with:\n          node-version: 24.22.3\n  publish:\n").replace(/( {2}publish:\n.*\n.*\n) {6}- uses: actions\/setup-node.*\n.*\n.*24\.22\.3\n/, "$1");
  assert.equal(moved.match(/setup-node/g).length, 1);
  assert.equal(hitsFor(WF, moved).length, 0);
});

test("a config without the entry is left as it is, and the last entry is never taken out", () => {
  const other = dependabot.split("  - package-ecosystem: npm")[0];
  assert.equal(dropEntry(other, DIR), other);
  assert.equal(dropEntry(`version: 2\nupdates:\n  - package-ecosystem: npm\n    directory: /${DIR}\n`, DIR), null);
});
