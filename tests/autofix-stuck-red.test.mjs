// flisk-sh/gel#240 and #241: a red autofix PR stayed stuck, and one unbuildable image held back every other file.
import test from "node:test";
import assert from "node:assert/strict";
import { isRed, rebuildChangesNothing } from "../lib/stale-pr.mjs";
import { dockerLeaveOut } from "../lib/fix-codescan.mjs";

test("a red PR is pushed again once the default branch moved, even with the same files", () => {
  assert.equal(rebuildChangesNothing({ sameFiles: true, oldBase: "a1", newBase: "a1" }), true);
  assert.equal(rebuildChangesNothing({ sameFiles: true, oldBase: "a1", newBase: "b2" }), false);
  assert.equal(rebuildChangesNothing({ sameFiles: false, oldBase: "a1", newBase: "a1" }), false);
});

test("red is a failed check, not a pending one", () => {
  assert.equal(isRed({ statusCheckRollup: [{ conclusion: "SUCCESS" }, { conclusion: "FAILURE" }] }), true);
  assert.equal(isRed({ statusCheckRollup: [{ conclusion: "", status: "IN_PROGRESS" }] }), false);
});

test("an image that does not build is put back, and blamed on the fix only if the old one built", () => {
  const restored = new Set();
  const build = (f) => {
    if (f === "old-breakage/Dockerfile" || (f === "fix-broke/Dockerfile" && !restored.has(f))) throw new Error("npm ci failed");
  };
  const got = dockerLeaveOut(["ok/Dockerfile", "old-breakage/Dockerfile", "fix-broke/Dockerfile"], build, (f) => restored.add(f));
  assert.deepEqual(got.map(({ file, broke }) => [file, broke]), [["old-breakage/Dockerfile", false], ["fix-broke/Dockerfile", true]]);
  assert.deepEqual([...restored], ["old-breakage/Dockerfile", "fix-broke/Dockerfile"]);
});
