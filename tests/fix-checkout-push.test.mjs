// flisk-sh/pages#359: the fixer took the token from a checkout whose job runs a script that pushes. Every publish by pull request
// failed from 2026-12-20 until someone asked why one was still open.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fixCheckout } from "../lib/fix-checkout.mjs";

const WF = `on:
  pull_request_target:
jobs:
  publish:
    runs-on: ubuntu-latest
    defaults:
      run:
        working-directory: services/app/web
    steps:
      - uses: actions/checkout@v7
        with:
          ref: main
      - run: bun scripts/publish-pr.ts
`;
const FILE = ".github/workflows/publish.yml";
function fix(script, wf = WF) {
  const root = mkdtempSync(join(tmpdir(), "gel-checkout-"));
  try {
    for (const [p, c] of [[FILE, wf], ["services/app/web/scripts/publish-pr.ts", script]]) { mkdirSync(dirname(join(root, p)), { recursive: true }); writeFileSync(join(root, p), c); }
    const out = fixCheckout(root, [{ file: FILE, line: 10, message: "checkout without persist-credentials: false" }]);
    return { ...out, text: readFileSync(join(root, FILE), "utf8") };
  } finally { rmSync(root, { recursive: true, force: true }); }
}

test("a job whose script pushes keeps its token, and the reason names the script", () => {
  const out = fix('const git = (...a) => run(tool("git"), a);\ngit("push", "origin", ref);\n');
  assert.equal(out.fixed, 0);
  assert.equal(out.text, WF);
  assert.match(out.unresolved[0].why, /services\/app\/web\/scripts\/publish-pr\.ts, which pushes/);
});

test("a script that does not push, or signs in by itself, does not hold the fix back", () => {
  for (const script of ['run("git", ["fetch"]); list.push("x");\n', 'git("-c", "credential.helper=!gh auth git-credential", "push", "origin", ref);\n', 'gh(["auth", "setup-git"]); git("push");\n']) {
    const out = fix(script);
    assert.equal(out.fixed, 1, script);
    assert.match(out.text, /persist-credentials: false/);
  }
  assert.equal(fix('git("push");\n', WF.replace("      - run: bun", "      - run: gh auth setup-git\n      - run: bun")).fixed, 1);
});
