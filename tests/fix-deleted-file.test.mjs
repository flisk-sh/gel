// `gel fix` marks new files for the after-score with `git add -N`. For a file the fixer deleted that staged the deletion, and the
// autofix's own `git add` then failed with "pathspec did not match any files" (flisk-sh/gel#644).
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const GEL = join(dirname(fileURLToPath(import.meta.url)), "../bin/gel.mjs");

const FLOW = `on: push
permissions:
  contents: read
jobs:
  publish:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0
        with:
          node-version: 24.22.3

      - name: Update npm for trusted publishing
        run: npm install --ignore-scripts --global "npm@$(node -p "require('./.github/npm-cli/package.json').dependencies.npm")"

      - name: Publish
        run: npm publish x.tgz --provenance
`;

test("the files of a fix that deletes some can all be staged afterwards", () => {
  const root = mkdtempSync(join(tmpdir(), "gel-deleted-"));
  const git = (...a) => execFileSync("git", ["-C", root, "-c", "user.name=t", "-c", "user.email=t@example.com", ...a], { encoding: "utf8" });
  const put = (f, text) => { mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), text); };
  try {
    put(".github/workflows/release.yml", FLOW);
    put(".github/npm-cli/package.json", '{ "private": true, "dependencies": { "npm": "12.2.3" } }\n');
    put(".github/npm-cli/README.md", "The npm pin.\n");
    git("init", "-q"); git("add", "-A"); git("commit", "-q", "-m", "start");
    let out;
    try { out = execFileSync(process.execPath, [GEL, "fix", "redundant-npm-install", "--root", root, "--repo", "flisk-sh/example", "--json"], { encoding: "utf8" }); } catch (e) { out = e.stdout; }
    assert.match(out, /^\s*\{/, out);
    const { files } = JSON.parse(out);
    assert.ok(files.includes(".github/npm-cli/README.md"), `the fixer deletes the folder: ${out}`);
    assert.equal(existsSync(join(root, ".github/npm-cli/README.md")), false);
    git("add", "--", ...files);
    assert.match(git("diff", "--cached", "--name-status"), /D\t\.github\/npm-cli\/README\.md/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
