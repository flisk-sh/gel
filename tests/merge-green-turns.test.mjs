// 2026-12-24: gel#643 was brought up to main and merged, and gel#645 and #646, green for 20 minutes, were held for it until the
// run ended. The run after a dogfood run made one pass, before the 10 minutes after the push were over (docs/adr/0051).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { mergeStay } from "../lib/heartbeat.mjs";
import { run } from "./merge-gh.mjs";

const pr = (n, over = {}) => ({ n, repo: "gel", url: `https://github.com/o/gel/pull/${n}`, behind: 1, running: 0, ...over });

test("three green pull requests in gel merge in one run, each tested on the main the one before it made", () => {
  const { out, log } = run([pr(1), pr(2), pr(3)], ["--wait", "1"]);
  assert.deepEqual(log, ["update 1", "merge 1", "update 2", "merge 2", "update 3", "merge 3"], out);
});

test("one that fails on today's main gives its turn to the next", () => {
  const { out, log } = run([pr(1, { fails: true }), pr(2)], ["--wait", "1"]);
  assert.deepEqual(log, ["update 1", "update 2", "merge 2"], out);
});

test("--wait-for stays for the named repository and for no other", () => {
  const other = pr(2, { repo: "chat", url: "https://github.com/o/chat/pull/2", behind: 0, running: 2 });
  assert.deepEqual(run([pr(1, { behind: 0, running: 2 })], ["--wait", "1", "--wait-for", "gel"]).log, ["merge 1"]);
  assert.deepEqual(run([other], ["--wait", "1", "--wait-for", "gel"]).log, []);
  assert.deepEqual(run([other], ["--wait", "1"]).log, ["merge 2"]);
});

test("the run after a dogfood run outlasts the 10 minutes after a push", () => {
  const w = readFileSync(new URL("../.github/workflows/merge-green.yml", import.meta.url), "utf8");
  const now = new Date();
  assert.ok(mergeStay("workflow_run", [{ event: "schedule", conclusion: "success", created_at: now.toISOString() }], now).wait > 10);
  // without an answer of the step before it, a run is a full one
  assert.match(w, /run: node scripts\/merge-stay\.mjs/);
  assert.match(w, /WAIT: \$\{\{ steps\.stay\.outputs\.wait \|\| '30' \}\}/);
  assert.match(w, /WAIT_FOR: \$\{\{ steps\.stay\.outputs\.wait_for \}\}/);
});
