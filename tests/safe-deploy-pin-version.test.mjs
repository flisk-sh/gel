// flisk-cli's action-consistency check rejects a `# main` pin comment: the pin must name a release. Fails without the fix.
import { test } from "node:test";
import assert from "node:assert/strict";
import { repin, actionPin } from "../lib/safe-deploy-land.mjs";

const SHA = "a".repeat(40);
const PIN = actionPin(SHA, "v1.5.0");

test("an early `# main` comment is replaced, a later release alone moves nothing, and nothing mutable is written", () => {
  const line = `      - uses: flisk-sh/.github/actions/safe-deploy@${SHA} # main\n`;
  const fixed = repin(line, PIN);
  assert.match(fixed, /# v1\.5\.0 \(\+a{7}\)\n/);
  assert.equal(repin(fixed, actionPin(SHA, "v1.6.0")), null);
  assert.throws(() => actionPin("main", "v1.5.0"), /cannot pin/);
  assert.throws(() => actionPin(SHA, undefined), /cannot pin/);
});
