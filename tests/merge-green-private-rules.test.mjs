// A private repository on a free plan has no branch rules API (HTTP 403), so gel/batch pull requests there were never merged.
import { test } from "node:test";
import assert from "node:assert/strict";
import { verdict, requiredChecks } from "../lib/merge-green.mjs";

const refused = () => { throw Object.assign(new Error("Command failed"), { stderr: "gh: Upgrade to GitHub Pro or make this repository public to enable this feature. (HTTP 403)" }); };
const at = "2027-01-02T11:58:00Z";
const pr = {
  headRefOid: "abc", pushes: [{ activity_type: "branch_creation", after: "abc", actor: { login: "flisk-gel[bot]" } }],
  createdAt: at, isDraft: false, labels: [], isCrossRepository: false, headRefName: "gel/batch", baseRefName: "main",
  reviewDecision: "", mergeable: "MERGEABLE", title: "chore(gel): batched changes (pin 6fbcb34)", files: [{ path: ".github/workflows/gel.yml" }],
  commits: [{ messageHeadline: "chore(gel): bump pin to 6fbcb34", committedDate: at, authors: [{ login: "flisk-gel[bot]" }] }],
};
const run = (name, conclusion, status = "completed") => ({ name, conclusion, status, started_at: at });
const ask = (...runs) => verdict({ pr, repo: "example", base: "main", runs, required: requiredChecks(refused), now: Date.parse(at) + 120_000 }).verdict;

test("the names come from the rules, and only the free-plan refusal is forgiven", () => {
  assert.deepEqual(requiredChecks(() => [{ type: "deletion" }, { type: "required_status_checks", parameters: { required_status_checks: [{ context: "Check" }] } }]), ["Check"]);
  assert.deepEqual(requiredChecks(() => []), []);
  assert.equal(requiredChecks(refused), null);
  assert.throws(() => requiredChecks(() => { throw new Error("HTTP 500"); }), /500/);
});

test("with no readable rules a batch pull request merges only after every check", () => {
  assert.equal(ask(run("gel", "success"), run("test", "success")), "merge");
  assert.equal(ask(run("gel", "success"), run("test", null, "in_progress")), "wait");
  assert.equal(ask(run("gel", "success"), run("test", "failure")), "skip");
  assert.equal(ask(), "wait"); // no check has registered yet
});
