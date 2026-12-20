import { test } from "node:test";
import assert from "node:assert/strict";
import { kind, isMajor, describe, needsAgent, rank, failingChecks, ASKED, reportMarkdown } from "../lib/open-prs.mjs";

const NOW = Date.parse("2026-12-21T00:00:00Z");
const pr = (extra = {}) => ({ number: 1, title: "fix: a", user: { login: "someone" }, head: { ref: "fix", repo: { full_name: "someone/r" } }, base: { ref: "main", repo: { full_name: "flisk-sh/r" } }, created_at: "2026-12-10T00:00:00Z", mergeable_state: "clean", changed_files: 2, additions: 10, deletions: 1, labels: [], ...extra });
const run = (name, conclusion, started = "2026-12-20T10:00:00Z") => ({ name, status: "completed", conclusion, started_at: started });

test("kind: a fork is a contributor; bots are told apart; a branch of the repository is ours", () => {
  assert.equal(kind(pr()), "contributor");
  assert.equal(kind(pr({ user: { login: "dependabot[bot]" } })), "dependabot");
  assert.equal(kind(pr({ user: { login: "flisk-gel[bot]" } })), "gel");
  assert.equal(kind(pr({ user: { login: "odykyi" }, head: { ref: "claude/x", repo: { full_name: "flisk-sh/r" } } })), "own");
  assert.equal(kind(pr({ head: { ref: "gone", repo: null } })), "contributor");
});

test("a Dependabot major is told from a minor", () => {
  assert.equal(isMajor("build(deps): bump hono from 4.13.22 to 5.0.3"), true);
  assert.equal(isMajor("bump typescript from 7.0.2 to 7.1.2"), false);
  assert.equal(isMajor("chore(deps): bump node from `454d0b0` to `86e5f87`"), false);
});

test("only the newest run of a check counts, and a cancelled or failed one is failing", () => {
  assert.deepEqual(failingChecks([run("ci", "failure"), run("ci", "success", "2026-12-20T11:00:00Z"), run("lint", "cancelled"), run("ok", "success")]), ["lint"]);
});

test("describe finds the day the agent last asked the contributor for a change", () => {
  const d = describe(pr(), [run("ci", "failure")], [{ body: "hi", created_at: "2026-12-11T00:00:00Z" }, { body: `please rebase ${ASKED}`, created_at: "2026-12-12T00:00:00Z" }], NOW);
  assert.equal(d.asked, "2026-12-12T00:00:00Z");
  assert.deepEqual(d.failing, ["ci"]);
  assert.equal(d.ageDays, 11);
  assert.equal(d.kind, "contributor");
});

test("a contributor PR always needs an agent; ours only after a day and only when something is wrong", () => {
  const mk = (extra, runs = []) => describe(pr(extra), runs, [], NOW);
  assert.equal(needsAgent(mk({})), true);
  assert.equal(needsAgent(mk({ draft: true })), false);
  assert.equal(needsAgent(mk({ labels: [{ name: "hold" }] })), false);
  const own = { user: { login: "odykyi" }, head: { ref: "claude/x", repo: { full_name: "flisk-sh/r" } } };
  assert.equal(needsAgent(mk({ ...own, created_at: "2026-12-20T20:00:00Z", mergeable_state: "dirty" })), false, "under a day: the merge and conflict jobs go first");
  assert.equal(needsAgent(mk({ ...own, mergeable_state: "dirty" })), true);
  assert.equal(needsAgent(mk({ ...own }, [run("ci", "failure")])), true);
  assert.equal(needsAgent(mk({ ...own })), false, "clean and green: the merge job takes it");
  assert.equal(needsAgent(mk({ user: { login: "dependabot[bot]" }, head: { ref: "dependabot/x", repo: { full_name: "flisk-sh/r" } }, title: "bump a from 1.0.0 to 2.0.0" })), true, "a held major");
});

test("contributor PRs that can merge now come first, then the oldest", () => {
  const a = describe(pr({ number: 1, created_at: "2026-12-01T00:00:00Z", mergeable_state: "dirty" }), [], [], NOW);
  const b = describe(pr({ number: 2, created_at: "2026-12-15T00:00:00Z" }), [], [], NOW);
  const c = describe(pr({ number: 3, created_at: "2026-12-12T00:00:00Z" }), [], [], NOW);
  assert.deepEqual(rank([a, b, c]).map((x) => x.number), [3, 2, 1]);
});

test("the report counts every kind", () => {
  const d = (k) => ({ kind: k });
  const md = reportMarkdown([{ repo: "o/a", prs: [d("contributor"), d("contributor"), d("gel")] }, { repo: "o/b", prs: [d("own")] }], "2026-12-21T00:00:00Z");
  assert.match(md, /4 pull requests need an agent: 2 from contributors, 0 Dependabot, 1 GEL, 1 ours\./);
});
