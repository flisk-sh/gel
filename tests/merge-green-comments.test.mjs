// A pull request with a review comment that nobody resolved is not merged (docs/adr/0123).
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { openComments } from "../lib/reviews.mjs";
import { run } from "./merge-gh.mjs";

const pr = (over) => [{ n: 1, repo: "chat", url: "https://github.com/o/chat/pull/1", behind: 0, running: 0, size: "minor", ...over }];

test("an open review comment holds the merge, a resolved one does not", () => {
  const { out, log } = run(pr({ threads: [true, false] }), []);
  assert.deepEqual(log, [], out);
  assert.match(out, /hold .*1 review comment is not resolved/);
  assert.deepEqual(run(pr({ threads: [true, true] }), []).log, ["merge 1"]);
});

test("comments that cannot be read hold it too", () => {
  const { out, log } = run(pr({ unreadable: true }), []);
  assert.deepEqual(log, [], out);
  assert.match(out, /^fail /m);
  assert.throws(() => openComments({ data: { repository: { pullRequest: { reviewThreads: { pageInfo: { hasNextPage: true }, nodes: [] } } } } }), /more than 100/);
});

test("a pull request with an open comment does not take the turn to be tested on today's main", () => {
  const gel = (n, over) => ({ ...pr({})[0], n, repo: "gel", url: `https://github.com/o/gel/pull/${n}`, behind: 1, ...over });
  const { out, log } = run([gel(1, { threads: [false] }), gel(2, {})], ["--wait", "1"]);
  assert.deepEqual(log, ["update 2", "merge 2"], out);
});

test("every GEL job that merges reads the comments first, only a revert does not", () => {
  const REVERTS = ["scripts/trace-watch.mjs", "scripts/mcp-verify.mjs"];
  const root = new URL("../", import.meta.url);
  const merging = ["scripts", "lib"].flatMap((d) => readdirSync(new URL(d, root)).filter((f) => f.endsWith(".mjs")).map((f) => `${d}/${f}`))
    .filter((f) => /"pr", "merge",[^\n]*"--(squash|merge)"/.test(readFileSync(new URL(f, root), "utf8")));
  assert.ok(merging.length >= 6, merging.join());
  assert.deepEqual(merging.filter((f) => !readFileSync(new URL(f, root), "utf8").includes("readOpen(gh, ") && !/readOpen\(\(\.\.\.a\)/.test(readFileSync(new URL(f, root), "utf8"))).sort(), REVERTS.sort());
});
