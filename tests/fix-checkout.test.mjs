import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fixCheckout, addPersistFalse, dropHeadRef } from "../lib/fix-checkout.mjs";
import { hitsFor } from "../guards/workflow-checkout-safety/index.mjs";
import { FIXERS, PR_FIXERS } from "../lib/fixers.mjs";

const F = ".github/workflows/deploy.yml";
const PIN = "actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1";
const run = (yml) => {
  const root = mkdtempSync(join(tmpdir(), "gel-fix-co-"));
  mkdirSync(join(root, ".github/workflows"), { recursive: true });
  writeFileSync(join(root, F), yml);
  const res = fixCheckout(root, hitsFor(F, yml));
  const after = readFileSync(join(root, F), "utf8");
  return { res, after, left: hitsFor(F, after) };
};
const deploy = (ifLine, checkout) => `name: Deploy
on:
  workflow_run:
    workflows: [Flisk CI]
    types: [completed]
    branches: [main]
  workflow_dispatch:
jobs:
  deploy:
${ifLine}
    runs-on: ubuntu-latest
    steps:
${checkout}
      - run: bunx wrangler@4 deploy
`;
const GATED = "    if: github.event_name == 'workflow_dispatch' || (github.event.workflow_run.conclusion == 'success' && github.event.workflow_run.event == 'push')";

test("a push-gated workflow_run head_sha checkout becomes github.sha, pinned to the tested commit (analytics#164)", () => {
  const { res, after, left } = run(deploy(GATED, `      - uses: ${PIN}\n        with:\n          ref: \${{ github.event.workflow_run.head_sha || github.sha }}\n          persist-credentials: false`));
  assert.equal(res.fixed, 1);
  assert.deepEqual(left, []);
  assert.doesNotMatch(after, /head_sha \|\|/);
  assert.match(after, /if: \(github\.event_name == 'workflow_dispatch' \|\| \(.*event == 'push'\)\) && \(github\.event_name != 'workflow_run' \|\| github\.event\.workflow_run\.head_sha == github\.sha\)\n/);
  assert.match(after, /with:\n {10}persist-credentials: false\n/);
});

test("both findings on one checkout are fixed, and an emptied with: goes", () => {
  const { res, after, left } = run(deploy("    if: github.event.workflow_run.event == 'push'", `      - uses: ${PIN}\n        with:\n          ref: \${{ github.event.workflow_run.head_sha }}`));
  assert.equal(res.fixed, 2);
  assert.deepEqual(left, []);
  assert.match(after, new RegExp(`uses: ${PIN.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\n {8}with:\\n {10}persist-credentials: false\\n`));
});

test("persist-credentials is added to a checkout with no with:", () => {
  const { res, after, left } = run(deploy(GATED, `      - uses: ${PIN}`));
  assert.equal(res.fixed, 1);
  assert.deepEqual(left, []);
  assert.match(after, /# v7\.0\.1\n {8}with:\n {10}persist-credentials: false\n {6}- run: bunx/);
});

test("pull request code and token-needing jobs are left for a person", () => {
  // no push gate: the head may be a fork's pull request
  const open = run(deploy("    if: github.event.workflow_run.conclusion == 'success'", `      - uses: ${PIN}\n        with:\n          persist-credentials: false\n          ref: \${{ github.event.workflow_run.head_sha }}`));
  assert.equal(open.res.fixed, 0);
  assert.match(open.res.unresolved[0].why, /pull request's code/);
  // an `||` branch that skips the gate
  const leaky = run(deploy("    if: github.event.workflow_run.event == 'push' || github.event.workflow_run.conclusion == 'success'", `      - uses: ${PIN}\n        with:\n          persist-credentials: false\n          ref: \${{ github.event.workflow_run.head_sha }}`));
  assert.equal(leaky.res.fixed, 0);
  // pull_request_target with the PR head
  const prt = run(`on: pull_request_target\njobs:\n  t:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: ${PIN}\n        with:\n          persist-credentials: false\n          ref: \${{ github.event.pull_request.head.sha }}\n`);
  assert.equal(prt.res.fixed, 0);
  // a later git push needs the persisted token
  const pushes = run(deploy(GATED, `      - uses: ${PIN}\n      - run: git push origin HEAD:gh-pages`));
  assert.equal(pushes.res.fixed, 0);
  assert.match(pushes.res.unresolved[0].why, /git push/);
});

test("the fixer is registered for PRs and the nightly loop, and edits only workflow files", () => {
  assert.ok(PR_FIXERS.includes("workflow-checkout-safety"));
  assert.equal(FIXERS["workflow-checkout-safety"].allowed(F), true);
  assert.equal(FIXERS["workflow-checkout-safety"].allowed("src/index.js"), false);
  assert.equal(typeof addPersistFalse, "function");
  assert.equal(typeof dropHeadRef, "function");
});
