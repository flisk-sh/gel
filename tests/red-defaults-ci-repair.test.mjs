import { test } from "node:test";
import assert from "node:assert/strict";
import { isCiRepair } from "../lib/red-defaults.mjs";

test("only a CI repair pull request holds a red repository back", () => {
  const pr = (ref, title) => ({ head: { ref }, title });
  assert.equal(isCiRepair(pr("claude/code-fix-main-ci-1a2b3c", "fix(ci): x")), true);
  assert.equal(isCiRepair(pr("claude/flisk-tools-search-6b1f3c", "fix(ci): escape page text")), true);
  assert.equal(isCiRepair(pr("claude/code-fix-main-green-d14b9e", "fix(ui): rebuild the bundle")), true);
  assert.equal(isCiRepair(pr("claude/code-fix-265-a5627e", "fix(factory): say why a run waits")), false);
  assert.equal(isCiRepair(pr("some-contributor/fix-main", "fix(ci): x")), false);
});
