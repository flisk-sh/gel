// "Merged" is not "right": what the fix report counts as rework (docs/adr/0074).
import { test } from "node:test";
import assert from "node:assert/strict";
import { REWORK_FIELDS, firstTry, fromNode, reworkOf } from "../lib/first-try.mjs";
import { markdown, rows } from "../lib/fix-report.mjs";

const loop = { merge: false, authors: ["GEL autofix", "flisk-gel"] };
const pr = (over = {}) => ({ repo: "o/a", title: "t", state: "MERGED", headRefName: "gel/fix-file-url-path", objections: 0, rebuilds: 0, commits: [loop], ...over });

test("a fix merged as GEL opened it is a first try, also after a merge of the default branch", () => {
  assert.equal(firstTry(pr()), true);
  assert.equal(firstTry(pr({ commits: [loop, { merge: true, authors: ["odykyi"] }] })), true);
});

test("each kind of rework is named", () => {
  // flisk-cli#1398: a reviewer asked for the built files, and a person committed them
  assert.equal(reworkOf(pr({ objections: 1, commits: [loop, { merge: false, authors: ["odykyi", "Claude"] }] })), "a reviewer asked for a change");
  assert.equal(reworkOf(pr({ commits: [loop, { merge: false, authors: ["odykyi"] }] })), "somebody else added a commit");
  assert.equal(reworkOf(pr({ rebuilds: 1 })), "GEL built it again");
  // run-my-agents#549: closed for another pull request with the same change and the missing part
  assert.equal(reworkOf(pr({ state: "CLOSED" })), "closed without merging");
});

test("an open pull request is neither a first try nor rework yet", () => {
  assert.equal(firstTry(pr({ state: "OPEN" })), false);
  assert.equal(reworkOf(pr({ state: "OPEN" })), null);
});

test("a search result carries what the fields ask for", () => {
  const node = { number: 7, title: "t", state: "MERGED", headRefName: "gel/fix-x", repository: { nameWithOwner: "o/a" }, reviews: { totalCount: 1 }, timelineItems: { filteredCount: 2, totalCount: 9 },
    commits: { nodes: [{ commit: { parents: { totalCount: 2 }, authors: { nodes: [{ name: "odykyi" }] } } }] } };
  assert.deepEqual(fromNode(node), { repo: "o/a", number: 7, title: "t", state: "MERGED", headRefName: "gel/fix-x", objections: 1, rebuilds: 2, commits: [{ merge: true, authors: ["odykyi"] }] });
  for (const field of ["reviews(", "first:1){filteredCount}", "parents(", "authors("]) assert.ok(REWORK_FIELDS.includes(field), field);
});

test("the report gives the share of finished fixes, and leaves the open ones out", () => {
  const list = rows({ fixers: ["file-url-path", "none"], prs: [pr(), pr({ objections: 1 }), pr({ state: "CLOSED" }), pr({ state: "OPEN" })], reverts: [], stuck: [], now: null, before: null });
  assert.equal(list[0].firstTry, 1);
  const md = markdown(list, { at: "", days: 30 });
  assert.match(md, /1 of the 3 finished ones were right the first time \(33%\)/);
  assert.match(md, /\| `file-url-path` \| - \| - \| - \| 4 \| 2 \| 33% \| 1 \| 1 \|/);
  assert.match(md, /\| `none` \| - \| - \| - \| 0 \| 0 \| - \|/);
});
