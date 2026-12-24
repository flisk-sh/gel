// A claude/* pull request merges by itself only when the owner's account and GEL alone pushed to its branch (docs/adr/0006).
import assert from "node:assert/strict";
import { test } from "node:test";
import { verdict } from "../lib/merge-green.mjs";

const at = "2027-01-01T00:00:00Z";
const pr = {
  headRefOid: "abc", createdAt: at, isDraft: false, labels: [], isCrossRepository: false, headRefName: "claude/x-abc123", baseRefName: "main",
  reviewDecision: "", mergeable: "MERGEABLE", author: { login: "odykyi" }, commits: [{ committedDate: at, authors: [{ login: "odykyi" }] }],
};
const ask = (pushes, over = {}) => verdict({ pr: { ...pr, pushes }, repo: "chat", base: "main", runs: [{ name: "test", conclusion: "success", status: "completed", started_at: at }], now: Date.parse("2027-01-02T12:00:00Z"), ...over });

test("an agent pull request someone else pushed to stays, whoever opened it and whoever its commits name", () => {
  const push = (login, after = "abc") => ({ activity_type: "push", after, actor: { login } });
  const made = (login) => ({ activity_type: "branch_creation", after: "old", actor: { login } });
  for (const [what, pushes] of Object.entries({
    "the owner's agent alone": [push("odykyi"), made("odykyi")],
    "GEL updated it or fixed a finding": [push("flisk-gel[bot]"), push("odykyi", "mid"), made("odykyi")],
    "a branch of the same name before, deleted since": [push("odykyi"), made("odykyi"), { activity_type: "branch_deletion", after: "0", actor: { login: "someone" } }],
  })) assert.equal(ask(pushes).verdict, "merge", what);
  for (const [what, pushes] of Object.entries({
    "someone else pushed last": [push("someone"), made("odykyi")],
    "GEL updated it after someone else pushed": [push("flisk-gel[bot]"), push("someone", "mid"), made("odykyi")],
    "someone else made the branch": [push("odykyi"), made("someone")],
    "a workflow's own token pushed": [push("github-actions[bot]"), made("odykyi")],
    "the record ends before the head commit": [push("odykyi", "older"), made("odykyi")],
    "the record does not reach the creation": [push("odykyi")],
    "there is no record": undefined,
  })) {
    const v = ask(pushes);
    assert.equal(v.verdict, "skip", what);
    assert.match(v.why, /push record does not show that only odykyi and GEL/);
  }
  assert.equal(ask([push("other"), made("other")], { author: "other" }).verdict, "merge");
  assert.equal(ask([push("odykyi"), made("odykyi")], { author: "other" }).verdict, "skip");
});
