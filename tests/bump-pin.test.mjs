import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { bumpPin, pinsIn, reportNewGuards, guardNamesIn, parseMax, DEFAULT_MAX, prAlreadyCurrent, allChecksGreen, canMergeGreen, autoMergeWithFallback, callerInputs, readsInputs } from "../lib/bump-pin.mjs";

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

test("parseMax: default 25, a positive integer, all lifts the cap, junk falls back", () => {
  assert.equal(parseMax(undefined), DEFAULT_MAX);
  assert.equal(DEFAULT_MAX, 25);
  assert.equal(parseMax("3"), 3);
  assert.equal(parseMax("all"), Infinity);
  for (const bad of ["0", "-1", "x", "1.5", ""]) assert.equal(parseMax(bad), DEFAULT_MAX);
});

test("prAlreadyCurrent: only a PR on the target with auto-merge on is skipped", () => {
  assert.equal(prAlreadyCurrent(null, NEW, true), false);
  assert.equal(prAlreadyCurrent({ pins: [NEW], autoMergeRequest: { enabledAt: "x" } }, NEW, true), true);
  assert.equal(prAlreadyCurrent({ pins: [NEW], autoMergeRequest: null }, NEW, true), false);
  assert.equal(prAlreadyCurrent({ pins: [NEW], autoMergeRequest: null }, NEW, false), true);
  assert.equal(prAlreadyCurrent({ pins: [OLD], autoMergeRequest: {} }, NEW, true), false);
  assert.equal(prAlreadyCurrent({ pins: [NEW, OLD], autoMergeRequest: {} }, NEW, true), false);
});

test("allChecksGreen and canMergeGreen", () => {
  const ok = { status: "completed", conclusion: "success" };
  assert.equal(allChecksGreen([]), false);
  assert.equal(allChecksGreen([ok, { status: "completed", conclusion: "skipped" }]), true);
  assert.equal(allChecksGreen([ok, { status: "in_progress", conclusion: null }]), false);
  assert.equal(allChecksGreen([ok, { status: "completed", conclusion: "failure" }]), false);
  assert.equal(canMergeGreen([ok], "CLEAN"), true);
  assert.equal(canMergeGreen([ok], "CLEAN", { reviewDecision: "CHANGES_REQUESTED" }), false);
  assert.equal(canMergeGreen([ok], "DIRTY"), false);
  assert.equal(canMergeGreen([{ status: "completed", conclusion: "cancelled" }], "CLEAN"), false);
});

const NOT_ALLOWED = "GraphQL: Pull request Auto merge is not allowed for this repository";
const fake = (attempts, { setting = () => {}, merge = () => true } = {}) => {
  const calls = [];
  const q = [...attempts];
  return { calls, deps: {
    attempt: () => { calls.push("attempt"); return q.shift() ?? ""; },
    enableSetting: () => { calls.push("setting"); setting(); },
    mergeGreen: () => { calls.push("merge"); return merge(); },
  } };
};

test("auto-merge on at once: no setting change, no direct merge", () => {
  const f = fake([""]);
  assert.deepEqual(autoMergeWithFallback(f.deps), { outcome: "auto", err: "" });
  assert.deepEqual(f.calls, ["attempt"]);
});

test("setting off: turn it on once and retry", () => {
  const f = fake([NOT_ALLOWED, ""]);
  assert.equal(autoMergeWithFallback(f.deps).outcome, "auto-after-setting");
  assert.deepEqual(f.calls, ["attempt", "setting", "attempt"]);
});

test("still refused after the setting retry: merge directly when green", () => {
  const f = fake([NOT_ALLOWED, NOT_ALLOWED]);
  assert.equal(autoMergeWithFallback(f.deps).outcome, "merged-green");
  assert.deepEqual(f.calls, ["attempt", "setting", "attempt", "merge"]);
});

test("refused and not green or not mergeable: stays manual, with the reason", () => {
  const f = fake([NOT_ALLOWED, NOT_ALLOWED], { merge: () => false });
  const r = autoMergeWithFallback(f.deps);
  assert.equal(r.outcome, "manual");
  assert.match(r.err, /not allowed/);
});

test("the setting call fails, or another error: falls through to merge green", () => {
  const f = fake([NOT_ALLOWED], { setting: () => { throw new Error("403 forbidden"); } });
  assert.equal(autoMergeWithFallback(f.deps).outcome, "merged-green");
  const g = fake(["some other failure"]);
  assert.equal(autoMergeWithFallback(g.deps).outcome, "merged-green");
  assert.deepEqual(g.calls, ["attempt", "merge"]);
});

test("a merge that throws is manual", () => {
  const f = fake([NOT_ALLOWED, NOT_ALLOWED], { merge: () => { throw Object.assign(new Error("x"), { stderr: "merge refused\nmore" }); } });
  assert.deepEqual(autoMergeWithFallback(f.deps), { outcome: "manual", err: "merge refused" });
});

test("a caller with CI inputs in `with:` still has both pins moved and its inputs kept", () => {
  const line = (sha) => `jobs:\n  gel:\n    uses: flisk-sh/gel/.github/workflows/gel.yml@${sha} # main ${sha.slice(0, 7)}\n    with: { gel_ref: ${sha}, mode: block, off: "dead-links, ice-score", config: '{"ignore":["a/**"]}' }\n`;
  const block = (sha) => `jobs:\n  gel:\n    uses: flisk-sh/gel/.github/workflows/gel.yml@${sha} # main ${sha.slice(0, 7)}\n    with:\n      mode: block\n      off: |\n        dead-links\n        ice-score\n      config: '{"ignore":["a/**"]}'\n      gel_ref: ${sha}\n`;
  for (const form of [line, block]) {
    assert.equal(bumpPin(form(OLD), NEW), form(NEW));
    assert.deepEqual(pinsIn(form(OLD)), [OLD]);
    assert.equal(callerInputs(form(OLD))[0].mode, "block");
  }
});

test("mode block from the caller's inputs also keeps new guards as warnings", () => {
  const old = [{ guards: [], unlistedBlocks: true }];
  const target = ["grasp", "north-star"];
  assert.deepEqual(reportNewGuards("{}", target, old, [{ mode: "block" }]).added, target);
  assert.deepEqual(reportNewGuards("{}", target, old, [{ config: '{"mode":"block"}' }]).added, target);
  assert.deepEqual(reportNewGuards("{}", target, old, [{ mode: "${{ vars.GEL }}" }]).added, target);
  assert.equal(reportNewGuards('{"mode":"block"}', target, old, [{ mode: "report" }]), null);
  assert.equal(reportNewGuards(null, target, old, [{ gel_ref: OLD }]), null);
  const fresh = reportNewGuards(null, ["grasp", "status-declared", "north-star"], [{ guards: ["status-declared", "north-star"], unlistedBlocks: true }], [{ mode: "block" }]);
  assert.deepEqual(JSON.parse(fresh.text), { guards: { grasp: "report", "status-declared": "report", "north-star": "report" } });
});

test("a caller's mode block never lists a default-blocking guard of the old pin as report", () => {
  const guards = ["secret-scan", "pinned-actions", "grasp", "legal-pages"];
  const out = reportNewGuards(null, guards, [{ guards: ["secret-scan", "pinned-actions", "grasp"], unlistedBlocks: false }], [{ mode: "block" }]);
  assert.deepEqual(out.added.filter((g) => ["secret-scan", "pinned-actions"].includes(g)), []);
  // legal-pages did not run at the old pin, so it starts as a warning
  assert.deepEqual(["grasp", "legal-pages"].filter((g) => out.added.includes(g)), ["grasp", "legal-pages"]);
});

test("an old pin that ignored inputs did not block unlisted guards for a caller's mode", () => {
  const guards = ["secret-scan", "grasp"];
  const old = (readsInputs) => [{ guards, unlistedBlocks: true, readsInputs }];
  assert.deepEqual(reportNewGuards(null, guards, old(false), [{ mode: "block" }]).added, ["grasp"]);
  assert.equal(reportNewGuards(null, guards, old(true), [{ mode: "block" }]), null);
  // the file's own mode did apply there
  assert.equal(reportNewGuards('{"mode":"block"}', guards, old(false), [{ mode: "block" }]), null);
});

test("readsInputs tells an engine with CI inputs from an older one", () => {
  assert.equal(readsInputs(readFileSync(new URL("../lib/config.mjs", import.meta.url), "utf8")), true);
  assert.equal(readsInputs("export const DEFAULT_BLOCK = [];"), false);
});

test("the gel-fix.yml caller moves with gel.yml, so a fix to the fixer reaches the repo", () => {
  const old = "a".repeat(40), target = "b".repeat(40);
  const caller = readFileSync(new URL("../templates/gel-fix-caller.yml", import.meta.url), "utf8").replace(/[0-9a-f]{40}/g, old);
  assert.deepEqual(pinsIn(caller), [old]);
  const next = bumpPin(caller, target, "v1.17.0");
  assert.deepEqual(pinsIn(next), [target]);
  assert.match(next, new RegExp(`gel-fix\\.yml@${target} # v1\\.17\\.0 \\(\\+bbbbbbb\\)`));
  assert.ok(!next.includes(old));
});
