// A pull request with a review comment that nobody resolved is not merged (docs/adr/0123).
import assert from "node:assert/strict";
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
