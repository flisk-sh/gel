import { test } from "node:test";
import assert from "node:assert/strict";
import { isLoopBranch } from "../guards/tests-with-change/index.mjs";
import { branchFor, editsFlagged, fixable, groups, holdMerge, isAlertBranch, overview, refuse, scannedClean } from "../lib/fix-alerts.mjs";

const alert = (number, rule, sev, path, repo = "o/a", tool = "CodeQL") => ({ number, tool: { name: tool }, rule: { id: rule, security_severity_level: sev }, repository: { full_name: repo }, most_recent_instance: { location: { path } } });
const list = [
  alert(1, "js/double-escaping", "high", "src/a.js"), alert(2, "js/double-escaping", "high", "src/b.js"),
  alert(3, "js/command-line-injection", "critical", "src/run.js", "o/b"), alert(4, "js/command-line-injection", "critical", "test/run.test.js", "o/b"),
  alert(5, "js/xss", "high", "src/x.js", "o/fork"), alert(6, "jssecurity:S5696", "high", "src/x.js", "o/a", "SonarCloud"),
];
const can = fixable(list, { skip: new Set(["o/fork"]) });

test("only CodeQL alerts in our own code outside tests are taken, the most severe first", () => {
  assert.deepEqual(can.map((a) => a.number), [1, 2, 3]);
  const g = groups(can);
  assert.deepEqual(g.map((x) => [x.repo, x.rule, x.safe, x.alerts.length]), [["o/b", "js/command-line-injection", false, 1], ["o/a", "js/double-escaping", true, 2]]);
  assert.equal(g[1].branch, "gel/fix-alert-js-double-escaping");
  assert.equal(branchFor("actions/cache-poisoning/poisonable-step"), "gel/alert-actions-cache-poisoning-poisonable-step");
});

test("the overview counts every open alert, also the ones nothing covers", () => {
  const lines = overview(list, can);
  assert.ok(lines.includes("| critical | 2 | 1 | 1 | 1 |"));
  assert.equal(lines.at(-1), "| **all** | 6 | 1 | 3 | 3 |");
});

test("a generated change may only touch the files the alerts name", () => {
  const g = groups(can)[1];
  const file = (filename, more = {}) => ({ filename, status: "modified", additions: 1, deletions: 1, ...more });
  assert.equal(refuse([file("src/a.js"), file("src/b.js")], g), null);
  assert.match(refuse([], g), /empty/);
  assert.match(refuse([file("src/c.js")], g), /no alert names/);
  assert.match(refuse([file("src/a.js"), file("package.json")], g), /dependency/);
  assert.match(refuse([file("test/a.test.js")], g), /test/);
  assert.match(refuse([file(".github/workflows/ci.yml")], g), /workflow/);
  assert.match(refuse([file("src/a.js", { status: "added" })], g), /adds/);
  assert.match(refuse([file("src/a.js", { additions: 90 })], g), /80 lines/);
});

test("a workflow rule may change the workflow its alert names", () => {
  const g = { rule: "actions/missing-workflow-permissions", alerts: [{ number: 1, path: ".github/workflows/ci.yml" }] };
  assert.equal(refuse([{ filename: ".github/workflows/ci.yml", status: "modified", additions: 2, deletions: 0 }], g), null);
});

test("a pull request merges only when tests passed and the scanner confirmed the fix", () => {
  const byGel = { activity_type: "branch_creation", after: "abc", actor: { login: "flisk-gel[bot]" } };
  const pr = (more = {}) => ({ headRefOid: "abc", pushes: [byGel], mergeStateStatus: "CLEAN", statusCheckRollup: [{ name: "test", conclusion: "SUCCESS" }, { name: "deploy", conclusion: "SKIPPED" }], ...more });
  const yes = { fixed: true, running: false };
  assert.equal(holdMerge(pr(), yes), null);
  assert.match(holdMerge(pr(), { ...yes, fixed: false }), /scanner/);
  assert.match(holdMerge(pr(), { ...yes, running: true }), /running/);
  assert.match(holdMerge(pr({ isDraft: true }), yes), /draft/);
  assert.match(holdMerge(pr({ pushes: [{ ...byGel, activity_type: "push", actor: { login: "someone" } }, { ...byGel, after: "old" }] }), yes), /push record/);
  assert.match(holdMerge(pr({ pushes: undefined }), yes), /push record/);
  assert.match(holdMerge(pr({ reviewDecision: "CHANGES_REQUESTED" }), yes), /changes requested/);
  assert.match(holdMerge(pr({ statusCheckRollup: [{ name: "test", conclusion: "FAILURE" }] }), yes), /failed/);
  assert.match(holdMerge(pr({ statusCheckRollup: [{ name: "CodeQL", conclusion: "SUCCESS" }] }), yes), /no test/);
  assert.match(holdMerge(pr({ mergeStateStatus: "BLOCKED" }), yes), /not allow/);
});

test("only a local fix is exempt from tests-with-change", () => {
  const safe = branchFor("js/double-escaping"), draft = branchFor("js/command-line-injection");
  assert.ok(isAlertBranch(safe) && isAlertBranch(draft));
  assert.equal(isLoopBranch(safe), true);
  assert.equal(isLoopBranch(draft), false);
});

test("the change must edit the lines every alert names", () => {
  const g = { alerts: [{ path: "a.js", start: 11, end: 12 }] };
  const patch = (body) => [{ filename: "a.js", patch: `@@ -10,4 +10,4 @@\n${body}` }];
  assert.ok(editsFlagged(patch(" ten\n eleven\n-twelve\n+other\n end"), g));
  assert.ok(!editsFlagged(patch("-ten\n+other\n eleven\n twelve\n end"), g));
  assert.ok(!editsFlagged(patch("-ten\n+other"), { alerts: [{ path: "b.js", start: 10, end: 10 }] }));
});

test("the scan must be of the pull request as it is now, and clean", () => {
  const g = { rule: "js/x" }, shas = ["head", "merge"], scan = [{ tool: { name: "CodeQL" }, commit_sha: "merge", error: "" }];
  assert.ok(scannedClean(g, { analyses: scan, open: [{ rule: { id: "js/other" } }], shas }));
  assert.ok(!scannedClean(g, { analyses: scan, open: [{ rule: { id: "js/x" } }], shas }));
  assert.ok(!scannedClean(g, { analyses: [], open: [], shas }));
  assert.ok(!scannedClean(g, { analyses: [{ ...scan[0], commit_sha: "old" }], open: [], shas }));
  assert.ok(!scannedClean(g, { analyses: [{ ...scan[0], error: "x" }], open: [], shas }));
});
