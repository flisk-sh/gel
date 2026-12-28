import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { STEPS, keptBy, run } from "../house/flisk/mistake-kept/index.mjs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const fix = (claim) => run({ changes: [{ status: "M", file: "src/list.js" }], ctx: { claim, subjects: ["fix: read every page"], prHead: "claude/x" } });

test("the example in the decision and the one in the check's own message are accepted", () => {
  const example = read("docs/adr/0105-a-fix-says-what-keeps-its-mistake-away.md").match(/```\n(Mistake:[^`]*)```/)[1];
  assert.deepEqual(keptBy(example), { mistake: "list-read-one-page", step: "rule", what: "unread-page" });
  assert.equal(fix(example).pass, true);
});

test("the principles every repository gets name both lines", () => {
  const told = read("lib/batch/principles.mjs");
  assert.match(told, /Mistake:/);
  assert.match(told, /Keeps:/);
});

test("the longest step wins, and a rule, a fixer or a shared file needs a name", () => {
  assert.equal(keptBy("Keeps: test of its kind").step, "test of its kind");
  assert.equal(keptBy("Keeps: test").step, "test");
  for (const step of STEPS.filter((s) => !s.startsWith("test"))) {
    assert.equal(keptBy(`Keeps: ${step}`).step, null, step);
    assert.deepEqual([keptBy(`Keeps: ${step} some-name`).step, keptBy(`Keeps: ${step} some-name`).what], [step, "some-name"]);
  }
});

test("Markdown around the lines and Windows line ends do not hide them", () => {
  assert.deepEqual(keptBy("## Why\r\n**Mistake:** `slow-text-pattern`\r\n**Keeps:** test\r\n"), { mistake: "slow-text-pattern", step: "test", what: "" });
});

test("a kind is a few words with dashes, not a sentence or one word", () => {
  for (const bad of ["Mistake: it broke again", "Mistake: bug", "Mistake:"]) assert.equal(keptBy(bad).mistake, null, bad);
});

test("a fix with only one of the two lines is told which one is missing", () => {
  const { pass, findings } = fix("Mistake: list-read-one-page");
  assert.equal(pass, false);
  assert.match(findings[0].message, /"Keeps:/);
  assert.doesNotMatch(findings[0].message, /"Mistake:/);
});
