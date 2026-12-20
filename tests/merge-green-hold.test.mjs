import { test } from "node:test";
import assert from "node:assert/strict";
import { capped } from "../lib/merge-green.mjs";

const v = { verdict: "merge", why: "every check passed" };
const bumped = new Set(["flisk-sh/a"]);

test("a Dependabot PR over the limit is reported as held, not as merged", () => {
  assert.equal(capped(v, { bot: true, repo: "flisk-sh/a", bumped, max: 5 }).verdict, "hold");
  assert.equal(capped(v, { bot: true, repo: "flisk-sh/b", bumped, max: 1 }).verdict, "hold");
});

test("others keep their verdict", () => {
  assert.equal(capped(v, { bot: false, repo: "flisk-sh/a", bumped, max: 1 }), v);
  assert.equal(capped(v, { bot: true, repo: "flisk-sh/b", bumped, max: 5 }), v);
  assert.equal(capped({ verdict: "wait" }, { bot: true, repo: "flisk-sh/a", bumped, max: 1 }).verdict, "wait");
});
