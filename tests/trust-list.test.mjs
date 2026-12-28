// The list of what Flisk trusts (flisk-sh/connectors ADR 0174): a green pull request never changes it by itself.
import { test } from "node:test";
import assert from "node:assert/strict";
import { pullState } from "../ledger/kinds.mjs";
import { trustHold, verdict } from "../lib/merge-green.mjs";
import { contributorVerdict } from "../lib/merge-contributor.mjs";

const LIST = "ethics/rules.json";
const T = "2026-12-28T10:00:00Z", head = "a".repeat(40);
const ask = (paths, repo = "connectors", headRefName = "claude/x") => verdict({
  pr: { url: `https://github.com/flisk-sh/${repo}/pull/1`, title: "t", body: "", headRefName, headRefOid: head, baseRefName: "main", createdAt: T, author: { login: "odykyi" }, labels: [], commits: [], files: paths.map((path) => ({ path })), mergeable: "MERGEABLE", pushes: [{ activity_type: "branch_creation", after: head, actor: { login: "odykyi" } }] },
  repo, base: "main", runs: [{ name: "selftest", status: "completed", conclusion: "success", started_at: T, completed_at: T }], now: Date.parse(T) + 3_600_000,
});

test("a change to the list waits for the owner, whoever's branch it is", () => {
  for (const branch of ["claude/x", "gel/batch"]) {
    const { verdict: v, why } = ask(["README.md", LIST], "connectors", branch);
    assert.deepEqual([v, pullState(v, why)], ["skip", "owner"], branch);
  }
  assert.equal(ask(["README.md", "client/ethics.js"]).verdict, "merge");
  assert.equal(ask([LIST], "learn").verdict, "merge", "only connectors holds the list");
});

test("a list of files that GitHub may have cut waits too", () => {
  const many = (n) => Array.from({ length: n }, (_, i) => `a/${i}`);
  assert.equal(ask(many(99)).verdict, "merge");
  assert.deepEqual([ask(many(100)).verdict, pullState("skip", ask(many(100)).why)], ["skip", "owner"]);
  assert.equal(trustHold("learn", [], true), null);
});

test("a fork that moves or edits the list is not merged on an approval", () => {
  for (const file of [{ filename: LIST }, { filename: "old.json", previous_filename: LIST }]) {
    const pr = { state: "open", head: { sha: head, repo: { full_name: "o/connectors" } }, base: { ref: "main", repo: { full_name: "flisk-sh/connectors" } }, user: { type: "User", login: "o" }, draft: false, labels: [], changed_files: 1 };
    const { verdict: v, why } = contributorVerdict({ pr, repo: "connectors", base: "main", files: [file] });
    assert.deepEqual([v, /what we trust/.test(why)], ["skip", true]);
  }
});
