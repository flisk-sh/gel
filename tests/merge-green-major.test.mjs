// A change to sign-in, money or stored data, or one that takes something away, is not merged before the owner said yes (docs/adr/0112).
import assert from "node:assert/strict";
import { test } from "node:test";
import { asks, isMajor, sizeNote } from "../lib/major.mjs";
import { run } from "./merge-gh.mjs";

const pr = (n, over = {}) => ({ n, repo: "chat", url: `https://github.com/o/chat/pull/${n}`, behind: 0, running: 0, check: "gel / GEL guards", ...over });

test("a major change is labelled and waits, a minor one merges", () => {
  const { out, log } = run([pr(1, { size: "major; sign-in: src/auth.js" })], []);
  assert.deepEqual(log, ["label hold,major"], out);
  assert.match(out, /waits for the owner/);
  assert.doesNotMatch(out, /auth\.js/, "the log is public, and a repository may be private");
  assert.deepEqual(run([pr(1, { size: "minor; a new page: majority.html" })], []).log, ["merge 1"]);
});

test("it merges once the owner took hold off", () => {
  assert.deepEqual(run([pr(1, { size: "major", labels: ["major"] })], []).log, ["merge 1"]);
  assert.deepEqual(run([pr(1, { size: "major", labels: ["major", "hold"] })], []).log, []);
});

test("it waits too where it can't be labelled", () => {
  const { out, log } = run([pr(1, { size: "major", noLabels: true })], []);
  assert.deepEqual(log, []);
  assert.match(out, /cannot be labelled/);
});

test("the note is one line, and the merge job reads it back", () => {
  const note = sizeNote({ size: "major", why: ["a page is gone: a\nb%0A::error::x"] });
  assert.equal(note.split("\n").length, 1);
  assert.doesNotMatch(note, /%/);
  assert.ok(isMajor([{ title: "GEL size", message: note.split("::").slice(2).join("::") }]));
  assert.equal(isMajor([{ title: "other", message: "major" }, { title: "GEL size", message: "patch" }]), false);
  assert.equal(sizeNote(null), null);
  assert.equal(asks({ verdict: "merge" }, { pr: {}, own: true }), false, "GEL's own and Dependabot's have their rules");
  assert.equal(asks({ verdict: "wait" }, { pr: {}, own: false }), false);
});
