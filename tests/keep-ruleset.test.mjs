import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { weaker, keep } from "../lib/keep-ruleset.mjs";

const want = JSON.parse(readFileSync(new URL("../.github/rulesets/gel-required.json", import.meta.url), "utf8"));
const live = (over = {}) => ({ ...structuredClone(want), id: 1, ...over });

test("the wanted ruleset requires GEL's guards and its self-test", () => {
  assert.deepEqual(weaker(want, live()), []);
  assert.deepEqual(want.rules[0].parameters.required_status_checks.map((c) => c.context), ["gel / GEL guards", "selftest"]);
});

test("every way of weakening it is seen, and a stricter one is left alone", () => {
  assert.deepEqual(weaker(want, live({ rules: [] })), ["the required_status_checks rule is gone", '"gel / GEL guards" is not required', '"selftest" is not required']);
  assert.deepEqual(weaker(want, live({ enforcement: "disabled" })), ["enforcement is disabled"]);
  assert.deepEqual(weaker(want, live({ conditions: { ref_name: { include: [], exclude: [] } } })), ["no longer covers ~DEFAULT_BRANCH"]);
  assert.deepEqual(weaker(want, live({ bypass_actors: [{ actor_type: "RepositoryRole", actor_id: 5, bypass_mode: "always" }] })), ["RepositoryRole can bypass"]);
  assert.equal(weaker(want, null).length, 1);
  assert.deepEqual(weaker(want, live({ rules: [...want.rules, { type: "deletion" }], bypass_actors: undefined })), []);
});

test("keep writes the wanted ruleset over an emptied one, and only then", () => {
  let now = live({ rules: [] });
  const writes = [];
  const read = (path) => (path.endsWith("/rulesets") ? [{ id: 1, name: want.name }] : now);
  const write = (method, path, body) => { writes.push(`${method} ${path}`); now = { ...body, id: 1 }; };
  assert.equal(keep({ repo: "o/r", want, read, write, apply: false }).length, 3);
  assert.deepEqual(writes, []);
  assert.equal(keep({ repo: "o/r", want, read, write, apply: true }).length, 3);
  assert.deepEqual(keep({ repo: "o/r", want, read, write, apply: true }), []);
  assert.deepEqual(writes, ["PUT repos/o/r/rulesets/1"]);
});

test("a write that does not take is an error, not a success", () => {
  const read = (path) => (path.endsWith("/rulesets") ? [{ id: 1, name: want.name }] : live({ rules: [] }));
  assert.throws(() => keep({ repo: "o/r", want, read, write: () => {}, apply: true }), /still weaker/);
});
