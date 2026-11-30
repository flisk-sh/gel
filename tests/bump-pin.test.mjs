import { test } from "node:test";
import assert from "node:assert/strict";
import { bumpPin, pinsIn, reportNewGuards, guardNamesIn } from "../lib/bump-pin.mjs";

test("a bump lists as report every guard that would start blocking, and nothing else", () => {
  const cfg = JSON.stringify({ mode: "block", guards: { "secret-scan": "block", "repo-health": "block" } }, null, 2);
  const target = ["secret-scan", "repo-health", "north-star", "grasp"];
  // old pin from before acc34be: north-star existed but, unlisted, only warned; grasp did not exist
  const out = reportNewGuards(cfg, target, [{ guards: ["secret-scan", "repo-health", "north-star"], unlistedBlocks: false }]);
  assert.deepEqual(out.added, ["north-star", "grasp"]);
  assert.deepEqual(JSON.parse(out.text).guards, { "secret-scan": "block", "repo-health": "block", "north-star": "report", grasp: "report" });
});

test("an unlisted guard that already blocked at the old pin keeps blocking", () => {
  const cfg = JSON.stringify({ mode: "block", guards: {} });
  const out = reportNewGuards(cfg, ["north-star", "grasp"], [{ guards: ["north-star"], unlistedBlocks: true }]);
  assert.deepEqual(out.added, ["grasp"]);
});

test("mode report, a missing or broken gel.json: nothing to add", () => {
  assert.equal(reportNewGuards(JSON.stringify({ mode: "report", guards: {} }), ["grasp"], [{ guards: [], unlistedBlocks: false }]), null);
  assert.equal(reportNewGuards("{ nope", ["grasp"], [{ guards: [], unlistedBlocks: false }]), null);
});

test("guardNamesIn reads the GUARD_NAMES array", () => {
  assert.deepEqual(guardNamesIn('export const GUARD_NAMES = ["a-b", "c"];\n'), ["a-b", "c"]);
});

const OLD = "bf44a026dd4e283b3a47c100d5dc0e09112a2464";
const OTHER = "15df52e9c5afa17814fdb336588e677f72feb40a";
const NEW = "9380890ea907a1bab0c8434a50146af27c8805a4";
const caller = (a, b) => `jobs:\n  gel:\n    uses: flisk-sh/gel/.github/workflows/gel.yml@${a} # v1.8.0\n    with: { gel_ref: ${b} }\n`;

test("both the uses SHA and gel_ref move, and the comment names the new commit", () => {
  const out = bumpPin(caller(OLD, OLD), NEW);
  assert.equal(out, `jobs:\n  gel:\n    uses: flisk-sh/gel/.github/workflows/gel.yml@${NEW} # main 9380890\n    with: { gel_ref: ${NEW} }\n`);
  assert.deepEqual(pinsIn(out), [NEW]);
});

test("a repo whose uses and gel_ref drifted apart ends up on one SHA", () => {
  assert.deepEqual(pinsIn(caller(OLD, OTHER)), [OLD, OTHER]);
  assert.deepEqual(pinsIn(bumpPin(caller(OLD, OTHER), NEW)), [NEW]);
});

test("the action form (flisk-sh/gel@sha) moves too", () => {
  const out = bumpPin(`      - uses: flisk-sh/gel@${OTHER} # v1.17.0 (+next-cta)\n`, NEW);
  assert.equal(out, `      - uses: flisk-sh/gel@${NEW} # main 9380890\n`);
});

test("a file without a GEL pin is left alone", () => {
  assert.equal(bumpPin("uses: flisk-sh/gel@v1\n", NEW), null);
});

test("only a full SHA is accepted as the target", () => {
  assert.throws(() => bumpPin(caller(OLD, OLD), "main"), /full commit SHA/);
});

test("with a release, the comment is the version a `# vN` check expects", () => {
  const out = bumpPin(`uses: flisk-sh/gel/.github/workflows/gel.yml@${"a".repeat(40)} # v1.8.0\n`, "9380890ea907a1bab0c8434a50146af27c8805a4", "v1.17.0");
  assert.match(out, /@9380890ea907a1bab0c8434a50146af27c8805a4 # v1\.17\.0 \(\+9380890\)\n$/);
});
