import { test } from "node:test";
import assert from "node:assert/strict";
import { dependabotHold } from "../lib/merge-green.mjs";

const a = "5780d67422f4671b3154b0cd5826fa1c6f887aa9", b = "4ded72574ef8003a0f03e8fa1b5c15e49e796dd4";
const own = `Updates \`flisk-sh/.github/.github/workflows/contributor-merged.yml\` from ${a} to ${b}`;
const title = "chore(deps): bump the workflow-actions group with 1 update";

test("a grouped bump of our own workflow's commit is not a major", () => {
  assert.equal(dependabotHold({ title, body: own }), null);
});

test("a major next to it in the group is still held", () => {
  assert.equal(dependabotHold({ title, body: `${own}\nUpdates \`mongodb\` from 7.10.1 to 8.0.0` }), "a runtime major version");
});
