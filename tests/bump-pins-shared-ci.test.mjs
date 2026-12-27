import { test } from "node:test";
import assert from "node:assert/strict";
import { heldBySharedCi } from "../lib/bump-pin.mjs";
import { run } from "../house/flisk/shared-ci/index.mjs";

const finding = [{ file: ".github/workflows/release.yml", line: 20, message: "shared-ci: job release publishes without the shared gate" }];

test("a repo with its own release or deploy workflow is not bumped (ADR-0009)", () => {
  assert.equal(heldBySharedCi(finding, null), true);
  assert.equal(heldBySharedCi(finding, JSON.stringify({ guards: { "secret-scan": "block" } })), true);
  assert.equal(heldBySharedCi(finding, "not json"), true);
});

test("no findings, or a config that turns the guard down, bumps as before", () => {
  assert.equal(heldBySharedCi([], null), false);
  assert.equal(heldBySharedCi(undefined, null), false);
  assert.equal(heldBySharedCi(finding, JSON.stringify({ guards: { "shared-ci": "report" } })), false);
  assert.equal(heldBySharedCi(finding, JSON.stringify({ guards: { "shared-ci": "off" } })), false);
  assert.equal(heldBySharedCi(finding, JSON.stringify({ mode: "report" })), false);
});

test("the real guard finds an ungated release job, and passes once it needs the gate", async () => {
  const ungated = "name: r\non: push\njobs:\n  release:\n    runs-on: ubuntu-latest\n    steps:\n      - run: gh release create v1\n";
  const gated = "name: r\non: push\njobs:\n  release-gate:\n    uses: flisk-sh/.github/.github/workflows/release-gate.yml@main\n  release:\n    needs: release-gate\n    runs-on: ubuntu-latest\n    steps:\n      - run: gh release create v1\n";
  const check = (text) => run({ files: [".github/workflows/r.yml"], read: async () => text, ctx: { repo: "flisk-sh/x" } });
  assert.equal(heldBySharedCi((await check(ungated)).findings, null), true);
  assert.equal(heldBySharedCi((await check(gated)).findings, null), false);
});
