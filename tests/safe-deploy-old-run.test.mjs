// flisk-sh/flisk-cli had a deploy that failed days before the rollout, refused by its own gate. Counting it kept
// "Ensure safe deploy" red for good. Without the workflow check in stuck(), the first two assertions of each test fail.
import { test } from "node:test";
import assert from "node:assert/strict";
import { stuck } from "../lib/safe-deploy-land.mjs";

const OLD = "      - run: npx wrangler deploy\n";
const NEW = `      - uses: flisk-sh/.github/actions/safe-deploy@${"a".repeat(40)} # main\n`;

test("a failed run of the workflow from before the rollout does not count", () => {
  const run = { conclusion: "failure", html_url: "u" };
  assert.equal(stuck(run, [], OLD), "");
  assert.equal(stuck(run, [], ""), "", "the workflow did not exist at that commit");
  assert.match(stuck(run, [], NEW), /failed: u/);
});

test("a skipped run from before the rollout does not count, even while the branch is red", () => {
  const run = { conclusion: "skipped" };
  assert.equal(stuck(run, ["action"], OLD), "");
  assert.equal(stuck(run, ["action"], ""), "");
  assert.match(stuck(run, ["action"], NEW), /action/);
});
