import { test } from "node:test";
import assert from "node:assert/strict";
import { contributorVerdict } from "../lib/merge-contributor.mjs";

const now = Date.parse("2026-12-23T12:00:00Z");
const at = "2026-12-23T10:00:00Z";
const user = (login, type = "User") => ({ login, type });
const review = (state, o = {}) => ({ state, commit_id: "head", submitted_at: at, user: user("maint"), ...o });
const run = (name, o = {}) => ({ name, app: { slug: "github-actions" }, status: "completed", conclusion: "success", started_at: at, completed_at: at, ...o });
const good = () => ({
  repo: "app", base: "main", now, approvers: ["maint", "boss", "reader"],
  pr: { state: "open", draft: false, labels: [], user: user("outsider"), head: { sha: "head", repo: { full_name: "outsider/app" } }, base: { ref: "main", repo: { full_name: "o/app" } }, changed_files: 1, mergeable: true, mergeable_state: "clean" },
  files: [{ filename: "src/a.js" }],
  reviews: [review("APPROVED")],
  timeline: [],
  permissions: { maint: "write", reader: "read", boss: "admin" },
  workflows: { total_count: 1, workflow_runs: [{ status: "completed", conclusion: "success" }] },
  runs: [run("test")],
  statuses: [],
  required: ["test"],
});
const judge = (change = () => {}) => { const x = good(); change(x); return contributorVerdict(x); };
const refused = (change, why, verdict = "skip") => { const v = judge(change); assert.equal(v.verdict, verdict, v.why); assert.match(v.why, why); };

test("an approved, green fork pull request merges", () => {
  assert.equal(judge().verdict, "merge");
  assert.equal(judge((x) => { x.pr.mergeable_state = "unstable"; }).verdict, "merge");
  assert.equal(judge((x) => { x.reviews.push(review("COMMENTED")); }).verdict, "merge", "a later comment takes nothing back");
});

test("only a named approver ships: write access alone is not enough", () => {
  refused((x) => { x.approvers = ["boss"]; }, /named approver/);
  refused((x) => { delete x.approvers; }, /named approver/);
  assert.equal(judge((x) => { delete x.approvers; x.reviews[0].user = user("AK-Lmn"); x.permissions["AK-Lmn"] = "write"; }).verdict, "merge");
});

test("the approval is current, by a person with write access who is not the author", () => {
  const no = /no approval of the head commit/;
  refused((x) => { x.reviews = []; }, no);
  refused((x) => { x.reviews[0].commit_id = "older"; }, no);
  refused((x) => { x.reviews[0].user = user("reader"); }, no);
  refused((x) => { x.reviews[0].user = user("stranger"); }, no);
  refused((x) => { x.reviews[0].user = user("boss", "Bot"); }, no);
  refused((x) => { x.reviews[0].user = user("boss"); x.pr.user = user("boss"); }, no);
  refused((x) => { x.reviews.push(review("DISMISSED")); }, no);
  refused((x) => { x.timeline = [{ event: "base_ref_changed", created_at: "2026-12-23T11:00:00Z" }]; }, /base branch changed/);
  refused((x) => { x.reviews[0].submitted_at = "2026-12-23T11:55:00Z"; }, /less than 10 minutes/, "wait");
});

test("any standing request for changes holds it, until that reviewer takes it back", () => {
  const no = review("CHANGES_REQUESTED", { user: user("reader"), commit_id: "older" });
  refused((x) => { x.reviews.unshift(no); }, /reader requests changes/);
  refused((x) => { x.reviews.push(no, review("COMMENTED", { user: user("reader") })); }, /requests changes/);
  assert.equal(judge((x) => { x.reviews.unshift(no); x.reviews.push(review("APPROVED", { user: user("reader") })); }).verdict, "merge");
});

test("what a fork may never do", () => {
  for (const repo of ["gel", ".github", "secrets", "ship"]) refused((x) => { x.repo = repo; }, /a person merges/);
  refused((x) => { x.pr.draft = true; }, /draft/);
  refused((x) => { x.pr.labels = [{ name: "hold" }]; }, /labelled hold/);
  refused((x) => { x.pr.head.repo.full_name = "o/app"; }, /not from a fork/);
  refused((x) => { x.pr.user = user("dependabot[bot]", "Bot"); }, /not opened by a person/);
  refused((x) => { x.pr.base.ref = "next"; }, /not main/);
  refused((x) => { x.files[0].filename = ".github/workflows/ci.yml"; }, /\.github/);
  refused((x) => { x.files[0] = { filename: "old.yml", previous_filename: ".github/actions/a/action.yml" }; }, /\.github/);
  refused((x) => { x.pr.changed_files = 3001; }, /not every changed file/);
});

test("the checks of the head commit", () => {
  refused((x) => { x.workflows.workflow_runs[0].conclusion = "action_required"; }, /await approval/);
  refused((x) => { x.workflows.workflow_runs[0] = { status: "waiting", conclusion: null }; }, /await approval/);
  refused((x) => { x.workflows.total_count = 101; }, /more than 100/);
  refused((x) => { x.workflows.workflow_runs[0] = { status: "queued", conclusion: null }; }, /checks running/, "wait");
  refused((x) => { x.runs.push(run("lint", { status: "in_progress", conclusion: null })); }, /checks running/, "wait");
  refused((x) => { x.runs.push(run("lint", { conclusion: "failure" })); }, /checks failed: lint/);
  refused((x) => { x.statuses = [{ context: "deploy", state: "error" }]; }, /checks failed: deploy/);
  refused((x) => { x.required = ["test", "CI passed"]; }, /not reported: CI passed/, "wait");
  refused((x) => { x.required = null; }, /cannot be read/);
  refused((x) => { x.required = []; }, /requires no check/);
  refused((x) => { x.pr.mergeable_state = "blocked"; }, /says blocked/);
  refused((x) => { x.pr.mergeable_state = "unknown"; }, /still checking/, "wait");
  refused((x) => { x.runs = [run("gel / GEL guards")]; x.required = ["gel / GEL guards"]; }, /no test or build check/);
  refused((x) => { x.runs = [run("test", { completed_at: "2026-12-01T00:00:00Z" })]; }, /over a week old/);
  refused((x) => { x.pr.mergeable = false; }, /merge conflict/);
  refused((x) => { x.pr.mergeable = null; }, /still checking/, "wait");
});
