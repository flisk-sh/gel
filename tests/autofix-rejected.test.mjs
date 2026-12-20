// flisk-cli#1092 and #1093: a PR a reviewer rejected waited for a person to close it.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isRejected, askAgain } from "../lib/stale-pr.mjs";

const loop = { authors: [{ name: "GEL autofix" }] };

test("only a change request on the loop's own commits makes a PR the loop's to redo", () => {
  assert.equal(isRejected({ reviewDecision: "CHANGES_REQUESTED", commits: [loop] }), true);
  assert.equal(isRejected({ reviewDecision: "", commits: [loop] }), false);
  assert.equal(isRejected({ reviewDecision: "CHANGES_REQUESTED", commits: [loop, { authors: [{ name: "Someone" }] }] }), false);
  assert.equal(isRejected(null), false);
});

test("the reviewer who requested changes is asked again, and a refusal does not stop the run", () => {
  const calls = [];
  const pr = { latestReviews: [{ state: "CHANGES_REQUESTED", author: { login: "rev" } }, { state: "COMMENTED", author: { login: "other" } }] };
  assert.match(askAgain((a) => calls.push(a), "o/r", "https://github.com/o/r/pull/7", pr), /asked rev/);
  assert.deepEqual(calls[0], ["api", "-X", "POST", "repos/o/r/pulls/7/requested_reviewers", "-f", "reviewers[]=rev"]);
  assert.match(askAgain(() => { throw new Error("403"); }, "o/r", "u/7", pr), /could not ask rev again: 403/);
});

test("a change to the fix rules runs the loop without waiting for the night", () => {
  const yml = readFileSync(new URL("../.github/workflows/autofix.yml", import.meta.url), "utf8");
  assert.match(yml, /push:\n    branches: \[main\]\n    paths: \[lib\/fix\*\.mjs, lib\/stale-pr\.mjs, scripts\/autofix\.mjs\]/);
});
