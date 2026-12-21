import { test } from "node:test";
import assert from "node:assert/strict";
import { alertRepos } from "../lib/alert-repos.mjs";

const never = () => assert.fail("not expected");

test("repos are found once each, by the fixer's own rules", () => {
  const rows = "o/a\tjs/bad-tag-filter\no/b\tother\no/a\tjs/bad-tag-filter\no/c\tjs/bad-tag-filter\n";
  assert.deepEqual(alertRepos(["js/bad-tag-filter"], () => rows, never), ["o/a", "o/c"]);
  assert.deepEqual(alertRepos(undefined, never, never), []);
});

test("a refused lookup is reported, not hidden, and stops nothing", () => {
  const said = [];
  const refused = () => { throw Object.assign(new Error("Command failed"), { stderr: "gh: Resource not accessible by integration (HTTP 403)\nmore" }); };
  assert.deepEqual(alertRepos(["x"], refused, (m) => said.push(m)), []);
  assert.equal(said.length, 1);
  assert.match(said[0], /could not be read.*HTTP 403\)$/);
});
