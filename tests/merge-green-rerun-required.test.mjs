// flisk-saas-starter#142 stood red from 07:38 UTC on 2026-12-27: a download got a 503, and the GEL guards were red because of it. A batch of
// GEL's own files is judged by its required checks alone, and that path did not hand its red checks to the restart (docs/adr/0014, 0056).
import assert from "node:assert/strict";
import { test } from "node:test";
import { GEL_ONLY_TITLES, mayRerun, RERUN, SINCE, verdict } from "../lib/merge-green.mjs";

const GUARDS = "gel / GEL guards", title = "chore(gel): bump pin to b9f2219";
const bot = { login: "flisk-gel[bot]", name: "flisk-gel[bot]" };
const pr = (over = {}) => ({
  url: "https://github.com/o/app/pull/142", createdAt: SINCE, isDraft: false, labels: [], isCrossRepository: false, headRefName: "gel/batch", headRefOid: "sha1", baseRefName: "main",
  reviewDecision: "", reviews: [], mergeable: "MERGEABLE", author: { login: "app/flisk-gel" }, title, body: "", files: [{ path: ".github/workflows/gel.yml" }, { path: "docs/gel.json" }],
  commits: [{ messageHeadline: title, committedDate: SINCE, authors: [bot] }], pushes: [{ activity_type: "branch_creation", after: "sha1", actor: { login: "flisk-gel[bot]" } }], ...over,
});
const run = (id, name, conclusion) => ({ id, name, status: conclusion ? "completed" : "in_progress", conclusion, started_at: SINCE, app: { slug: "github-actions" } });
const SMOKE = run(1, "smoke test", "failure"), RED = run(2, GUARDS, "failure"), DOCTOR = run(3, "doctor", "success");
const judge = (runs, { statuses = [], ...over } = {}) => verdict({ pr: pr(over), repo: "app", base: "main", runs, statuses, required: [GUARDS] });

test("the batch of this test is one that waits for its required checks only", () => {
  assert.ok(GEL_ONLY_TITLES.some((t) => t.test(title)));
  assert.match(judge([SMOKE, RED, DOCTOR]).why, /^GEL-only batch: required checks failed: gel \/ GEL guards$/);
});

test("every red check is handed on, also the one that is not required", () => {
  const v = judge([SMOKE, RED, DOCTOR]);
  assert.equal(v.verdict, "skip");
  assert.deepEqual(v.failedRuns.map((r) => r.name), ["smoke test", GUARDS]);
  assert.equal(mayRerun(pr()), true);
});

test("nothing is handed on while a check runs, or when a commit status is red or pending", () => {
  assert.equal(judge([SMOKE, RED, run(3, "doctor", null)]).failedRuns, undefined);
  for (const state of ["failure", "error", "pending"]) assert.equal(judge([SMOKE, RED], { statuses: [{ context: "deploy", state }] }).failedRuns, undefined, state);
});

test("a red check that is not required still stops nothing", () => {
  assert.equal(judge([SMOKE, run(2, GUARDS, "success")]).verdict, "merge");
});

test("after the restart the batch is still GEL's own, and gets no second one", () => {
  const again = { commits: [...pr().commits, { messageHeadline: RERUN, committedDate: SINCE, authors: [bot] }] };
  assert.equal(judge([SMOKE, run(2, GUARDS, "success")], again).verdict, "merge");
  assert.equal(mayRerun(pr(again)), false);
});
