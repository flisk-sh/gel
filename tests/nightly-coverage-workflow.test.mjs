// Inside autofix.yml the check waited hours behind other jobs and was cancelled out of their queue (2026-12-20).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (f) => readFileSync(new URL(`../.github/workflows/${f}`, import.meta.url), "utf8");

test("the coverage check has its own workflow and queue, and a push proves it as a dry run", () => {
  const w = read("nightly-coverage.yml");
  assert.match(w, /group: nightly-coverage\n/);
  assert.match(w, /schedule:\n    - cron:/);
  assert.match(w, /actions: write/);
  assert.match(w, /github\.event_name == 'push' && '--dry-run'/);
  assert.doesNotMatch(read("autofix.yml"), /nightly-coverage/);
});
