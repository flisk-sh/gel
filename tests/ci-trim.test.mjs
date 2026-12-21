import { test } from "node:test";
import assert from "node:assert/strict";
import { parseYaml } from "../lib/yaml-lite.mjs";
import { GEL_ONLY, concurrencyReason, expandInlineOn, ensureConcurrency, ensureGelSkip, gelSkipReason, requiredBlocksSkip } from "../lib/ci-trim.mjs";

const SHA = "f4a7cf54a888162729b0710bfbc54e92b0128c80";
const flisk = (on, jobs = `  codeql:\n    uses: flisk-sh/.github/.github/workflows/codeql.yml@${SHA} # v1.5.0\n`) =>
  `name: Flisk CI\n\non:\n${on}\npermissions:\n  contents: read\n\njobs:\n${jobs}`;
const PR = "  pull_request:\n  push:\n    branches: [main]\n  workflow_dispatch:\n";

test("the shared CI skips a PR that only moves GEL's files", () => {
  const text = flisk(PR);
  assert.equal(gelSkipReason(text), null);
  const out = ensureGelSkip(text);
  assert.deepEqual(parseYaml(out).on.pull_request["paths-ignore"], GEL_ONLY);
  assert.equal(parseYaml(out).on.push.branches[0], "main", "other triggers stay");
  assert.equal(ensureGelSkip(out), null, "a second run changes nothing");
});

test("a pull_request with types or branches keeps them and gains the skip", () => {
  const out = ensureGelSkip(flisk("  pull_request:\n    branches: [main]\n    types: [opened, synchronize]\n  push:\n"));
  const pr = parseYaml(out).on.pull_request;
  assert.deepEqual(pr.branches, ["main"]);
  assert.deepEqual(pr.types, ["opened", "synchronize"]);
  assert.deepEqual(pr["paths-ignore"], GEL_ONLY);
});

test("pull_request: {} becomes a block", () => {
  const out = ensureGelSkip(flisk("  pull_request: {}\n  push:\n"));
  assert.deepEqual(parseYaml(out).on.pull_request["paths-ignore"], GEL_ONLY);
});

test("an existing paths-ignore list gains only the missing GEL files", () => {
  const out = ensureGelSkip(flisk('  pull_request:\n    paths-ignore:\n      - "**.md"\n      - "docs/gel.json"\n  push:\n'));
  assert.deepEqual(parseYaml(out).on.pull_request["paths-ignore"], ["**.md", "docs/gel.json", ".github/workflows/gel*.yml", ".github/workflows/endowment.yml"]);
});

test("the workflow that runs the GEL guards is never skipped", () => {
  const jobs = `  codeql:\n    uses: flisk-sh/.github/.github/workflows/codeql.yml@v1\n  gel:\n    uses: flisk-sh/gel/.github/workflows/gel.yml@v1\n`;
  assert.match(gelSkipReason(flisk(PR, jobs)), /GEL guards/);
});

test("a workflow that is not the shared CI, or filters on paths:, is left alone", () => {
  assert.match(gelSkipReason(flisk(PR, "  t:\n    runs-on: ubuntu-latest\n    steps: []\n")), /calls none/);
  assert.match(gelSkipReason(flisk("  pull_request:\n    paths: [src/**]\n")), /paths:/);
  assert.match(gelSkipReason(flisk("  push:\n")), /does not run on pull_request/);
  assert.match(gelSkipReason(`on: [pull_request]\njobs:\n  c:\n    uses: flisk-sh/.github/.github/workflows/ci.yml@v1\n`), /not a block/);
});

test("a required check from this workflow blocks the skip; one from another workflow does not", () => {
  const jobs = `  build-test:\n    uses: flisk-sh/.github/.github/workflows/ci.yml@v1\n  verify:\n    name: Verify\n    runs-on: ubuntu-latest\n    steps: []\n`;
  const text = flisk(PR, jobs);
  assert.equal(requiredBlocksSkip(["gel / GEL guards", "e2e / e2e (flisk up)"], text), null);
  assert.equal(requiredBlocksSkip([], text), null);
  assert.match(requiredBlocksSkip(null, text), /cannot be read/);
  assert.match(requiredBlocksSkip(["build-test / Build and test"], text), /Build and test/);
  assert.match(requiredBlocksSkip(["Verify"], text), /Verify/);
  assert.match(requiredBlocksSkip(["code scanning (CodeQL)"], flisk(PR)), /code scanning/);
  assert.equal(requiredBlocksSkip(["code scanning (CodeQL)"], text), null, "no CodeQL in this workflow");
});

test("a pull_request workflow without concurrency gains a per-PR group before jobs:", () => {
  const text = flisk(PR);
  assert.equal(concurrencyReason(text), null);
  const out = ensureConcurrency(text);
  const y = parseYaml(out);
  assert.match(y.concurrency.group, /github\.event\.pull_request\.number \|\| github\.run_id/);
  assert.equal(y.concurrency["cancel-in-progress"], true);
  assert.match(out, /\n\n# a new push[^\n]*\nconcurrency:\n[^\n]*\n[^\n]*\n\njobs:/);
  assert.equal(ensureConcurrency(out), null);
});

test("a workflow with a group, a job-level group, or label/close triggers is left alone", () => {
  assert.match(concurrencyReason(flisk(PR).replace("jobs:", "concurrency: x\njobs:")), /has a concurrency/);
  assert.match(concurrencyReason(flisk(PR, "  t:\n    concurrency: t\n    runs-on: ubuntu-latest\n")), /has a concurrency/);
  assert.match(concurrencyReason(flisk("  pull_request:\n    types: [opened, labeled]\n")), /labels/);
  assert.match(concurrencyReason(flisk("  pull_request:\n    types: [closed]\n")), /labels/);
  assert.match(concurrencyReason(flisk("  pull_request_target:\n  push:\n")), /does not run on pull_request/);
  assert.match(concurrencyReason("on: [push, pull_request]\njobs: {}\n"), /not a block/);
  assert.match(concurrencyReason(flisk("  pull_request:\n  workflow_call:\n")), /reusable/);
  assert.match(concurrencyReason("on: [push, pull_request_target]\njobs: {}\n"), /does not run/);
});

test("both changes apply to the same file", () => {
  const out = ensureConcurrency(ensureGelSkip(flisk(PR)));
  const y = parseYaml(out);
  assert.deepEqual(y.on.pull_request["paths-ignore"], GEL_ONLY);
  assert.ok(y.concurrency.group);
  assert.ok(y.jobs.codeql);
});

test("a one-line on: becomes a block the other rewrites can use", () => {
  const text = "name: ci\non: [push, pull_request]\njobs:\n  t:\n    runs-on: ubuntu-latest\n    steps: []\n";
  const out = expandInlineOn(text);
  assert.deepEqual(Object.keys(parseYaml(out).on), ["push", "pull_request"]);
  assert.equal(concurrencyReason(out), null);
  assert.ok(parseYaml(ensureConcurrency(out)).concurrency.group);
  assert.deepEqual(Object.keys(parseYaml(expandInlineOn("on: pull_request # ci\njobs: {}\n")).on), ["pull_request"]);
  assert.equal(expandInlineOn("on:\n  push:\n"), null, "a block stays");
  assert.equal(expandInlineOn("on: { push: { branches: [main] } }\n"), null, "a flow map stays");
});
