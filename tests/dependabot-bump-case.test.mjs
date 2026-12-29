// Dependabot writes "Bump" with a capital where the commit has a prefix. The merge job read the commit SHAs of such a title
// as version numbers and held flisk-sh/gel#841 and #842 as a major version.
import { test } from "node:test";
import assert from "node:assert/strict";
import { dependabotHold } from "../lib/merge-green.mjs";

const hold = (title) => dependabotHold({ title });
const sha = (start, fill) => start + fill.repeat(40 - start.length);

for (const bump of ["bump", "Bump"]) {
  test(`"${bump}": a new commit of a flisk-sh workflow, or a new digest, is no major version`, () => {
    assert.equal(hold(`chore(deps): ${bump} flisk-sh/.github/.github/workflows/x.yml from ${sha("7c43", "a")} to ${sha("531a", "b")}`), null);
    assert.equal(hold(`chore(deps): ${bump} node from \`454d0b0\` to \`5f34ae8\``), null);
  });
  test(`"${bump}": a major version and another owner's commit are still held`, () => {
    assert.equal(hold(`chore(deps): ${bump} hono from 4.0.0 to 5.0.0`), "a runtime major version");
    assert.notEqual(hold(`chore(deps): ${bump} other/action from ${sha("7c43", "a")} to ${sha("531a", "b")}`), null);
  });
}
