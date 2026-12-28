import { test } from "node:test";
import assert from "node:assert/strict";
import { REPEAT, fixesOf, kinds, kindsMarkdown, repeats } from "../lib/mistakes.mjs";
import { besideRepair, counted, inTurn } from "../lib/red-defaults.mjs";

let n = 0;
const pr = (repo, keeps, more = {}) => { n++; return { title: "fix(list): show all", body: `Why.\n\nMistake: list-read-one-page\nKeeps: ${keeps}`, author_association: "MEMBER", user: { type: "User" }, repository_url: `https://api.github.com/repos/o/${repo}`, number: n, html_url: `https://github.com/o/${repo}/pull/${n}`, pull_request: { merged_at: new Date(Date.UTC(2026, 11, 28, 0, n)).toISOString() }, ...more }; };
const lines = (...prs) => repeats(fixesOf(prs), "o/gel");

test("seen once, nothing is asked", () => assert.deepEqual(lines(pr("a", "test")), {}));

test("twice in one repository asks that repository for a test of all of its kind", () => {
  const out = lines(pr("a", "test"), pr("a", "test"));
  assert.deepEqual(Object.keys(out), ["o/a"]);
  assert.match(out["o/a"][0], /^Mistake seen again: list-read-one-page, fixed 2 times here .*"Keeps: test of its kind"$/);
  assert.deepEqual(lines(pr("a", "test"), pr("a", "test"), pr("a", "test of its kind")), {});
});

test("in two repositories it asks GEL for a check, until a fix has one", () => {
  const out = lines(pr("a", "test"), pr("b", "test of its kind"));
  assert.deepEqual(Object.keys(out), ["o/gel"]);
  assert.match(out["o/gel"][0], /in 2 repositories .*"Keeps: rule <the check>"$/);
  for (const keeps of ["rule unread-page", "fixer lists", "shared list.js"]) assert.deepEqual(lines(pr("a", "test"), pr("b", "test"), pr("gel", keeps)), {}, keeps);
});

test("different kinds are not added up", () => {
  assert.deepEqual(lines(pr("a", "test"), pr("a", "test", { body: "Mistake: slow-text-pattern\nKeeps: test" })), {});
});

test("a stranger, an open pull request, a feature and a fix without the lines are not counted; an app is", () => {
  const not = [{ author_association: "CONTRIBUTOR" }, { author_association: "NONE" }, { pull_request: { merged_at: null } }, { title: "feat: list" }, { body: null }, { body: `Mistake: ${"very-".repeat(20)}long\nKeeps: test` }];
  assert.deepEqual(fixesOf(not.map((more) => pr("a", "test", more))), []);
  assert.equal(fixesOf([pr("a", "test", { author_association: "NONE", user: { type: "Bot" } })]).length, 1);
});

test("the record names the strongest step", () => {
  const record = kinds(fixesOf([pr("a", "test"), pr("b", "rule unread-page"), pr("b", "test")]));
  assert.deepEqual(record, [{ kind: "list-read-one-page", fixes: 3, repos: ["o/a", "o/b"], keeps: "rule unread-page" }]);
  assert.match(kindsMarkdown(record), /\| list-read-one-page \| 3 \| o\/a, o\/b \| rule unread-page \|/);
  assert.equal(kindsMarkdown([]), "");
});

test("on the fix list it is not red, and it does not take the place of a red check", () => {
  const line = `${REPEAT}list-read-one-page, fixed 2 times here`;
  assert.deepEqual(counted([line, "ci"]), ["ci"]);
  assert.deepEqual(besideRepair([line]), []);
  const list = [{ repo: "o/again", failing: [line] }, ...["a", "b", "c", "d"].map((x) => ({ repo: `o/${x}`, failing: ["ci"] }))];
  const { red } = inTurn(list, "2026-12-28T03:20:00Z");
  assert.equal(red.length, 4);
  assert.equal(red.at(-1).repo, "o/again");
});
