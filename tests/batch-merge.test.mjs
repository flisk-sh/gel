// How the merge job treats gel/batch (scripts/batch.mjs): all gelOnly producers merge on the required checks alone
// (docs/adr/0014), anything else waits for every check. And the hand-commit check on that branch.
import { test } from "node:test";
import assert from "node:assert/strict";
import { verdict, batchGelOnly, requiredOnly, GEL_ONLY_TITLES, ORG_JOBS, RETRY } from "../lib/merge-green.mjs";
import { handMade } from "../lib/org-pr.mjs";
import { PRODUCERS } from "../lib/batch/index.mjs";
import { titlesRe } from "../lib/batch/plan.mjs";
import { TITLE as TRIM } from "../lib/batch/ci-trim.mjs";

const now = Date.parse("2027-01-02T12:00:00Z");
const at = "2027-01-02T11:58:00Z";
const gel = [{ login: "flisk-gel[bot]", name: "flisk-gel[bot]" }];
const commit = (messageHeadline, authors = gel) => ({ messageHeadline, committedDate: at, authors });
const batchPr = (over = {}) => ({
  createdAt: at, isDraft: false, labels: [], isCrossRepository: false, headRefName: "gel/batch", baseRefName: "main",
  reviewDecision: "", mergeable: "MERGEABLE", title: "chore(gel): batched changes (pin 6fbcb34)",
  files: [{ path: ".github/workflows/gel.yml" }, { path: "docs/gel.json" }],
  commits: [commit("chore(gel): bump pin to 6fbcb34")], ...over,
});
const run = (name, conclusion, status = "completed") => ({ name, conclusion, status, started_at: at });
const GEL = "gel / GEL guards";
const ask = (pr, runs, required = [GEL]) => verdict({ pr, repo: "grow", base: "main", runs, required, now });

test("gel/batch is a branch the merge job merges", () => assert.ok(ORG_JOBS.includes("gel/batch")));

test("every gelOnly producer's title is one the merge rule knows, and no other", () => {
  for (const p of PRODUCERS) {
    const patterns = { pin: "chore(gel): bump pin to 6fbcb34", "deploy-workflow": "ci(gel): deploy by itself after every merge", "dependabot-alerts": "fix(deps): update semver for Dependabot alerts (GEL)" };
    const sample = p.title instanceof RegExp ? patterns[p.name] : p.title;
    assert.equal(typeof sample, "string", p.name);
    assert.equal(GEL_ONLY_TITLES.some((t) => t.test(sample)), p.gelOnly, p.name);
  }
});

test("an org PR of gelOnly producers merges once the required check passed, the tests still running", () => {
  assert.equal(requiredOnly(batchPr()), "GEL-only batch");
  const v = ask(batchPr(), [run(GEL, "success"), run("test", null, "in_progress")]);
  assert.equal(v.verdict, "merge");
  assert.match(v.why, /^GEL-only batch: gel \/ GEL guards passed/);
  assert.equal(ask(batchPr(), [run(GEL, null, "in_progress")]).verdict, "wait");
  assert.equal(ask(batchPr(), [run(GEL, "failure")]).verdict, "skip");
});

test("an org PR with any other producer waits for every check", () => {
  const mixed = batchPr({ files: [{ path: ".github/workflows/gel.yml" }, { path: ".github/workflows/ci.yml" }], commits: [commit("chore(gel): bump pin to 6fbcb34"), commit(TRIM)] });
  assert.equal(batchGelOnly(mixed), false);
  assert.equal(ask(mixed, [run(GEL, "success"), run("test", null, "in_progress")]).verdict, "wait");
  assert.equal(ask(mixed, [run(GEL, "success"), run("test", "failure")]).verdict, "skip");
  assert.equal(ask(mixed, [run(GEL, "success"), run("test", "success")]).verdict, "merge");
});

test("ci-trim touching only gel.yml still waits: the rule follows the producers, not only the files", () => {
  const pr = batchPr({ files: [{ path: ".github/workflows/gel.yml" }], commits: [commit(TRIM)] });
  assert.equal(batchGelOnly(pr), false);
  assert.equal(ask(pr, [run(GEL, "success"), run("test", null, "queued")]).verdict, "wait");
});

test("a file outside GEL's own, a hand commit or another branch takes the normal path", () => {
  assert.equal(batchGelOnly(batchPr({ files: [{ path: "src/index.js" }] })), false);
  assert.equal(batchGelOnly(batchPr({ commits: [commit("chore(gel): bump pin to 6fbcb34"), commit("fix: by hand", [{ login: "someone", name: "someone" }])] })), false);
  assert.equal(batchGelOnly(batchPr({ headRefName: "gel/other" })), false);
  assert.equal(batchGelOnly(batchPr({ files: [] })), false);
  // the merge job's own retry commit does not count against it
  assert.equal(batchGelOnly(batchPr({ commits: [commit("chore(gel): bump pin to 6fbcb34"), commit(RETRY)] })), true);
  assert.equal(batchGelOnly(batchPr({ files: [{ path: ".github/workflows/gel-fix.yml" }, { path: ".github/workflows/endowment.yml" }] })), true);
});

test("the hand-commit check on gel/batch takes every producer's commits as the job's own", () => {
  const re = titlesRe(PRODUCERS);
  const c = (m, login = "flisk-gel[bot]") => ({ author: { login }, commit: { message: `${m}\n\nSigned-off-by: flisk-gel[bot]` } });
  assert.equal(handMade([c("chore(gel): bump pin to 6fbcb34"), c(TRIM)], "flisk-gel[bot]", re), false);
  assert.equal(handMade([c("chore(gel): bump pin to 6fbcb34"), c(RETRY)], "flisk-gel[bot]", re), false);
  assert.equal(handMade([c("chore(gel): bump pin to 6fbcb34"), c("fix: keep the old pin")], "flisk-gel[bot]", re), true);
  assert.equal(handMade([c(TRIM, "someone")], "flisk-gel[bot]", re), true);
});

import { requiredChecks } from "../lib/merge-green.mjs";
test("requiredChecks: a free-plan private repo has no rules API, so every check run is required", () => {
  const refused = () => { throw Object.assign(new Error("x"), { stderr: "gh: Upgrade to GitHub Pro or make this repository public to enable this feature. (HTTP 403)" }); };
  assert.deepEqual(requiredChecks(refused, ["a", "b", "a"]), ["a", "b"]);
  assert.deepEqual(requiredChecks(() => [{ type: "required_status_checks", parameters: { required_status_checks: [{ context: "Check" }] } }], ["a"]), ["Check"]);
  assert.throws(() => requiredChecks(() => { throw new Error("HTTP 500"); }, []));
});
