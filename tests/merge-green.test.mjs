import assert from "node:assert/strict";
import { test } from "node:test";
import { needsPushes, ORG_JOBS, verdict } from "../lib/merge-green.mjs";

const now = Date.parse("2027-01-02T12:00:00Z");
const pr = {
  headRefOid: "abc", pushes: [{ activity_type: "branch_creation", after: "abc", actor: { login: "odykyi" } }],
  createdAt: "2027-01-01T00:00:00Z", isDraft: false, labels: [], isCrossRepository: false, headRefName: "claude/x-abc123",
  baseRefName: "main", reviewDecision: "", mergeable: "MERGEABLE", commits: [{ committedDate: "2027-01-01T00:00:00Z" }],
};
const run = (name, conclusion, status = "completed", started_at = "2027-01-01T01:00:00Z") => ({ name, conclusion, status, started_at });
const ask = (over = {}) => verdict({ pr, repo: "chat", base: "main", runs: [run("test", "success")], now, ...over });

test("a green agent pull request merges", () => {
  assert.equal(ask().verdict, "merge");
  assert.equal(ask({ runs: [run("test", "success"), run("docs", "skipped")], statuses: [{ context: "Sonar", state: "success" }] }).verdict, "merge");
});

test("an agent pull request someone else pushed to stays, whoever opened it and whoever its commits name", () => {
  const push = (login, after = "abc") => ({ activity_type: "push", after, actor: { login } });
  const made = (login) => ({ activity_type: "branch_creation", after: "old", actor: { login } });
  const at = (pushes, over) => ask({ pr: { ...pr, author: { login: "odykyi" }, commits: [{ committedDate: pr.createdAt, authors: [{ login: "odykyi" }] }], pushes }, ...over });
  for (const [what, pushes] of Object.entries({
    "the owner's agent alone": [push("odykyi"), made("odykyi")],
    "GEL updated it or fixed a finding": [push("flisk-gel[bot]"), push("odykyi", "mid"), made("odykyi")],
    "a branch of the same name before, deleted since": [push("odykyi"), made("odykyi"), { activity_type: "branch_deletion", after: "0", actor: { login: "someone" } }],
  })) assert.equal(at(pushes).verdict, "merge", what);
  for (const [what, pushes] of Object.entries({
    "someone else pushed last": [push("someone"), made("odykyi")],
    "GEL updated it after someone else pushed": [push("flisk-gel[bot]"), push("someone", "mid"), made("odykyi")],
    "someone else made the branch": [push("odykyi"), made("someone")],
    "a workflow's own token pushed": [push("github-actions[bot]"), made("odykyi")],
    "the record ends before the head commit": [push("odykyi", "older"), made("odykyi")],
    "the record does not reach the creation": [push("odykyi")],
    "there is no record": undefined,
  })) {
    const v = at(pushes);
    assert.equal(v.verdict, "skip", what);
    assert.match(v.why, /push record does not show that only odykyi and GEL/);
  }
  assert.equal(at([push("other"), made("other")], { author: "other" }).verdict, "merge");
  assert.equal(at([push("odykyi"), made("odykyi")], { author: "other" }).verdict, "skip");
});

test("nothing merges while a check runs, or before one passed", () => {
  assert.equal(ask({ runs: [run("test", "success"), run("gel / GEL guards", null, "in_progress")] }).verdict, "wait");
  assert.equal(ask({ statuses: [{ context: "Sonar", state: "pending" }] }).verdict, "wait");
  assert.equal(ask({ runs: [] }).verdict, "wait");
  assert.equal(ask({ runs: [run("label", "skipped")] }).verdict, "wait");
  assert.equal(ask({ pr: { ...pr, commits: [{ committedDate: "2027-01-02T11:55:00Z" }] } }).verdict, "wait");
  assert.equal(ask({ pr: { ...pr, mergeable: "UNKNOWN" } }).verdict, "wait");
});

test("a red or cancelled check blocks, unless a newer run of it passed", () => {
  for (const bad of ["failure", "cancelled", "timed_out", "action_required"]) assert.equal(ask({ runs: [run("test", bad)] }).verdict, "skip", bad);
  assert.equal(ask({ statuses: [{ context: "Sonar", state: "failure" }] }).verdict, "skip");
  assert.equal(ask({ runs: [run("test", "cancelled"), run("test", "success", "completed", "2027-01-01T02:00:00Z")] }).verdict, "merge");
  assert.equal(ask({ runs: [run("test", "success"), run("test", "failure", "completed", "2027-01-01T02:00:00Z")] }).verdict, "skip");
});

test("key-holding repositories, drafts, holds, forks, other branches, disputed pull requests stay", () => {
  assert.equal(ask({ repo: "secrets" }).verdict, "skip");
  for (const over of [
    { isDraft: true }, { labels: [{ name: "hold" }] }, { isCrossRepository: true }, { headRefName: "dependabot/npm/x" },
    { baseRefName: "claude/other" }, { reviewDecision: "CHANGES_REQUESTED" }, { mergeable: "CONFLICTING" },
  ]) assert.equal(ask({ pr: { ...pr, ...over } }).verdict, "skip", JSON.stringify(over));
});

test("gel and .github merge like any other repository", () => {
  for (const repo of ["gel", ".github"]) assert.equal(ask({ repo }).verdict, "merge", repo);
});

const dep = {
  ...pr, headRefOid: "abc", pushes: [{ activity_type: "branch_creation", after: "abc", actor: { login: "dependabot[bot]" } }],
  author: { login: "app/dependabot" }, headRefName: "dependabot/npm/x", createdAt: "2026-12-01T00:00:00Z",
  title: "chore(deps): bump x from 1.2.0 to 1.3.0", commits: [{ committedDate: "2027-01-01T00:00:00Z", authors: [{ login: "dependabot[bot]" }] }],
};
const tests = [run("test", "success", "completed", "2027-01-02T01:00:00Z")];
const bot = (over = {}, rest = {}) => verdict({ pr: { ...dep, ...over }, repo: "chat", base: "main", runs: tests, now, ...rest }).verdict;

test("a tested Dependabot minor merges, backlog included", () => {
  assert.equal(bot(), "merge");
  assert.equal(bot({ title: "chore(deps-dev): bump vitest from 1.6.1 to 5.1.2" }), "merge");
});

test("runtime majors, untested, hand-edited and pages updates stay", () => {
  for (const title of ["chore(deps): bump x from 1.2.0 to 2.0.0", "chore(deps): bump x from 0.3.0 to 0.4.0", "chore(deps): bump the all group with 2 updates"]) assert.equal(bot({ title }), "skip", title);
  assert.equal(bot({ title: "chore(deps): bump the all group with 2 updates", body: "Updates `a` from 1.0.0 to 1.0.1\nUpdates `b` from 2.0.0 to 3.0.0" }), "skip");
  assert.equal(bot({}, { runs: [run("codeql / Analyze", "success")] }), "skip");
  assert.equal(bot({}, { repo: "pages" }), "skip");
  assert.equal(bot({ commits: [{ committedDate: "2027-01-01T00:00:00Z", authors: [{ login: "x" }] }] }), "skip");
});

test("a Dependabot branch someone else pushed to stays, whoever its commits name; GEL's own pushes are fine", () => {
  const record = (login) => [{ activity_type: "push", after: "abc", actor: { login } }, { ...dep.pushes[0], after: "old" }];
  const commits = [...dep.commits, { committedDate: "2027-01-01T00:00:00Z", authors: [{ login: "", name: "GEL autofix" }] }];
  assert.equal(bot({ commits, pushes: record("someone") }), "skip");
  assert.equal(bot({ commits, pushes: record("flisk-gel[bot]") }), "merge");
});

test("week-old checks run again before a merge", () => {
  assert.equal(bot({}, { runs: [run("test", "success", "completed", "2026-12-01T00:00:00Z")] }), "update");
});

test("GEL's org pull requests merge when green, secrets and old ones included; holds and other gel branches stay", () => {
  const orgJob = { ...pr, headRefOid: "abc", pushes: [{ activity_type: "branch_creation", after: "abc", actor: { login: "flisk-gel[bot]" } }], headRefName: "gel/bump-pin", createdAt: "2026-12-01T00:00:00Z" };
  assert.equal(ask({ pr: orgJob }).verdict, "merge");
  assert.equal(ask({ pr: orgJob, repo: "secrets" }).verdict, "merge");
  assert.equal(ask({ pr: orgJob, runs: [run("test", "success"), run("pin check", "failure")] }).verdict, "skip");
  assert.equal(ask({ pr: { ...orgJob, labels: [{ name: "hold" }] } }).verdict, "skip");
  assert.equal(ask({ pr: { ...orgJob, isCrossRepository: true } }).verdict, "skip");
  for (const headRefName of ["gel/fix-crawl-trap", "gel/add-guards", "gel/other"]) assert.equal(ask({ pr: { ...pr, headRefName } }).verdict, "skip", headRefName);
});

test("a branch that only carries an org job's name stays, whoever its commits name, in secrets too", () => {
  const byGel = { activity_type: "branch_creation", after: "old", actor: { login: "flisk-gel[bot]" } };
  const push = (login, after = "abc") => ({ activity_type: "push", after, actor: { login } });
  for (const headRefName of ORG_JOBS) {
    const org = (pushes) => ({ ...pr, headRefName, headRefOid: "abc", pushes, commits: [{ committedDate: pr.createdAt, authors: [{ login: "flisk-gel[bot]", name: "GEL autofix" }] }] });
    assert.ok(needsPushes(org()), headRefName);
    for (const repo of ["chat", "secrets"]) {
      assert.equal(ask({ repo, pr: org([push("flisk-gel[bot]"), byGel]) }).verdict, "merge", headRefName);
      for (const [what, pushes] of Object.entries({
        "someone else pushed last": [push("someone"), byGel],
        "someone else pushed before GEL": [push("flisk-gel[bot]"), push("someone", "mid"), byGel],
        "someone else created the branch": [push("flisk-gel[bot]"), { ...byGel, actor: { login: "someone" } }],
        "the record ends before the head commit": [push("flisk-gel[bot]", "older"), byGel],
        "the record does not reach the creation": [push("flisk-gel[bot]")],
        "there is no record": undefined,
      })) {
        const v = ask({ repo, pr: org(pushes) });
        assert.equal(v.verdict, "skip", `${headRefName} in ${repo}: ${what}`);
        assert.match(v.why, /push record/);
      }
    }
  }
});
