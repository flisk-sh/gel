import { test } from "node:test";
import assert from "node:assert/strict";
import { queue, claimed, finishedHunts, priority, isHunt, reportMarkdown, retry } from "../lib/open-issues.mjs";

const issue = (number, labels = [], extra = {}) => ({ number, title: `issue ${number}`, labels: labels.map((name) => ({ name })), user: { login: "odykyi" }, created_at: "2026-12-10T10:00:00Z", ...extra });

test("priority reads P0 and 'priority: P2'; no label goes last", () => {
  assert.equal(priority(issue(1, ["P0"])), 0);
  assert.equal(priority(issue(2, ["bug", "priority: P2"])), 2);
  assert.equal(priority(issue(3, ["bug"])), 5);
});

test("the queue is lowest priority number first, ready-for-agent before the rest, then oldest", () => {
  const q = queue([issue(5, ["priority: P2"]), issue(4, ["priority: P2", "ready-for-agent"]), issue(9, ["P0"]), issue(2)]);
  assert.deepEqual(q.map((i) => i.number), [9, 4, 5, 2]);
});

test("pull requests, bug hunts and issues labelled for a person are left out", () => {
  const q = queue([
    issue(1, [], { pull_request: {} }),
    issue(2, [], { title: "Find 10 bugs: the tabs" }),
    issue(3, ["needs-info"]),
    issue(4, ["needs: owner decision"]),
    issue(5, ["wontfix"]),
    issue(6, ["bug"]),
  ]);
  assert.deepEqual(q.map((i) => i.number), [6]);
});

test("an issue that an open claude/ pull request closes is taken; other branches do not claim", () => {
  const pulls = [
    { head: { ref: "claude/x-fix-1a2b3c" }, title: "fix(x): a", body: "Closes #6 and fixes #7.\nResolves #8" },
    { head: { ref: "dependabot/npm/y" }, title: "bump", body: "Fixes #9" },
  ];
  assert.deepEqual([...claimed(pulls)].sort(), [6, 7, 8]);
  assert.deepEqual(queue([issue(6), issue(7), issue(9)], pulls).map((i) => i.number), [9]);
});

test("a hunt is finished once ten issues say they were found in it", () => {
  const hunt = issue(100, [], { title: "Find 10 bugs: terminal pane and downloads" });
  const bugs = (n) => Array.from({ length: n }, (_, k) => issue(200 + k, [], { body: "Found in bug hunt #100\n\n## Problem" }));
  assert.equal(isHunt(hunt), true);
  assert.deepEqual(finishedHunts([hunt, ...bugs(9)]), []);
  assert.deepEqual(finishedHunts([hunt, ...bugs(10)]), [{ number: 100, title: hunt.title, bugs: 10 }]);
});

test("the limit caps the queue and the report counts every repository", () => {
  assert.equal(queue(Array.from({ length: 30 }, (_, k) => issue(k + 1)), [], { limit: 20 }).length, 20);
  const md = reportMarkdown([{ repo: "o/a", open: 5, queued: 3, taken: 1, hunts: [] }, { repo: "o/b", open: 9, queued: 9, taken: 0, hunts: [{ number: 1 }] }], "2026-12-20T22:00:00Z");
  assert.match(md, /14 open issues in 2 repositories; 12 are in the queues below \(at most 20 each\)\./);
  assert.ok(md.indexOf("o/b") < md.indexOf("o/a"));
});

test("retry runs again after a 502, stops on a 404 and gives up after the last try", () => {
  let n = 0;
  assert.equal(retry(() => { if (++n < 3) throw Object.assign(new Error("x"), { stderr: "gh: Server Error (HTTP 502)" }); return "ok"; }, { wait: () => {} }), "ok");
  assert.equal(n, 3);
  n = 0;
  assert.throws(() => retry(() => { n++; throw Object.assign(new Error("x"), { stderr: "gh: Not Found (HTTP 404)" }); }, { wait: () => {} }));
  assert.equal(n, 1);
  n = 0;
  assert.throws(() => retry(() => { n++; throw Object.assign(new Error("x"), { stderr: "HTTP 503" }); }, { tries: 3, wait: () => {} }));
  assert.equal(n, 3);
});

import { setAside, GAVE_UP } from "../lib/open-issues.mjs";

test("an issue an agent gave up on makes room for the next one, and only enough comments are read to fill the queue", () => {
  const read = [];
  const commentsOf = (n) => { read.push(n); return n === 1 || n === 3 ? [{ body: `no free way to run it ${GAVE_UP}` }] : [{ body: "me too" }]; };
  const { work, aside } = setAside(queue([1, 2, 3, 4, 5, 6].map((n) => issue(n))), commentsOf, 3);
  assert.deepEqual(work.map((i) => i.number), [2, 4, 5]);
  assert.equal(aside, 2);
  assert.deepEqual(read, [1, 2, 3, 4, 5]);
});
