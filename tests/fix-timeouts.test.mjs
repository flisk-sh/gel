import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { addTimeouts, fixTimeouts, DEFAULT_MINUTES } from "../lib/fix-timeouts.mjs";
import { run } from "../guards/workflow-timeouts/index.mjs";
import { outsideOf } from "../lib/fixers.mjs";

const F = ".github/workflows/ci.yml";
const scan = (t) => run({ files: [F], read: () => t }).findings;
const fix = (t) => addTimeouts(t, scan(t).map((f) => f.line));

test("puts the limit next to runs-on, and a second run finds nothing", () => {
  const r = fix("on: push\njobs:\n  a:\n    # why\n    runs-on: ubuntu-latest # pinned\n    steps:\n      - run: x\n  b:\n    needs: a\n    runs-on: ubuntu-latest\n    steps: [{ run: y }]\n");
  assert.equal(r.text, `on: push\njobs:\n  a:\n    # why\n    runs-on: ubuntu-latest # pinned\n    timeout-minutes: ${DEFAULT_MINUTES}\n    steps:\n      - run: x\n  b:\n    needs: a\n    runs-on: ubuntu-latest\n    timeout-minutes: ${DEFAULT_MINUTES}\n    steps: [{ run: y }]\n`);
  assert.equal(r.done, 2);
  assert.deepEqual(scan(r.text), []);
});

test("never changes a limit that is there", () => {
  const r = fix("jobs:\n  a:\n    runs-on: x\n    timeout-minutes: 5\n    steps:\n      - run: x\n  b:\n    runs-on: x\n    steps:\n      - run: x\n");
  assert.match(r.text, /timeout-minutes: 5\n/);
  assert.equal(r.text.match(/timeout-minutes/g).length, 2);
});

test("a runs-on over several lines gets the limit before the first key", () => {
  const r = fix("jobs:\n  a:\n    runs-on:\n      - ubuntu-latest\n    steps:\n      - run: x\n");
  assert.equal(r.text, "jobs:\n  a:\n    timeout-minutes: 60\n    runs-on:\n      - ubuntu-latest\n    steps:\n      - run: x\n");
});

test("text inside a script that looks like a key is not taken for one", () => {
  const r = fix("jobs:\n  a:\n    steps:\n      - run: |\n          cat <<X\n    runs-on: fake\n");
  assert.equal(r.done, 1);
  assert.match(r.text, /a:\n {4}(steps|timeout-minutes)/);
});

test("leaves for a person: self-hosted, a long or computed step limit, inline jobs, YAML it cannot read", () => {
  for (const [why, t] of [
    [/self-hosted/, "jobs:\n  a:\n    runs-on: [self-hosted, linux]\n    steps:\n      - run: x\n"],
    [/step sets a limit/, "jobs:\n  a:\n    runs-on: x\n    steps:\n      - run: x\n        timeout-minutes: 120\n"],
    [/step sets a limit/, "jobs:\n  a:\n    runs-on: x\n    steps:\n      - run: x\n        timeout-minutes: ${{ inputs.t }}\n"],
    [/inline/, "jobs:\n  a: { runs-on: x, steps: [{ run: x }] }\n"],
    [/not YAML GEL can read/, "x: &a 1\njobs:\n  a:\n    runs-on: *a\n    steps:\n      - run: x\n"],
    [/Windows/, "jobs:\r\n  a:\r\n    runs-on: x\r\n    steps:\r\n      - run: x\r\n"],
  ]) {
    const r = fix(t);
    assert.equal(r.text, t);
    assert.match(r.left[0]?.why ?? "nothing reported", why);
  }
});

test("on disk: fixes what it can and lists the rest", () => {
  const root = mkdtempSync(join(tmpdir(), "gel-tmo-"));
  mkdirSync(join(root, ".github/workflows"), { recursive: true });
  const t = "jobs:\n  a:\n    runs-on: ubuntu-latest\n    steps:\n      - run: x\n  b:\n    runs-on: self-hosted\n    steps:\n      - run: x\n";
  writeFileSync(join(root, F), t);
  const res = fixTimeouts(root, scan(t));
  assert.deepEqual([res.files, res.fixed, res.unresolved.length], [[F], 1, 1]);
  assert.equal(scan(readFileSync(join(root, F), "utf8")).length, 1);
  assert.deepEqual(outsideOf("workflow-timeouts", [F, "docs/gel.json"]), ["docs/gel.json"]);
});
