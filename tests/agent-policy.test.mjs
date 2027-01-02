// The policy for the owner's agents (docs/adr/0079): the file is sound, the checker finds what it must, and what it says of its controls is true.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { hash, run } from "../house/flisk/shared-files/index.mjs";
import { Ledger } from "../ledger/engine.mjs";
import { pullState } from "../ledger/kinds.mjs";
import { nodeStore } from "../ledger/node-store.mjs";
import { CHECKED, page, POLICY as LINK } from "../ledger/page.mjs";
import { POLICY, problems, violations } from "../lib/agent-policy.mjs";
import { POLICY_PATHS, verdict } from "../lib/merge-green.mjs";
import { copyOf } from "../lib/shared-files.mjs";

const text = readFileSync(new URL(`../${POLICY}`, import.meta.url), "utf8"), policy = JSON.parse(text);
/** Every version and the hash of its text. A new text is a new version: add a line, never change one. */
const VERSIONS = { 1: "ab7c9f85", 2: "6ef60028", 3: "dbc67446" };

const changed = (edit) => { const p = structuredClone(policy); edit(p); return problems(JSON.stringify(p)); };

test("the policy is sound", () => assert.deepEqual(problems(text), []));

test("a changed text has a new version", () => {
  assert.equal(VERSIONS[policy.version], hash(text), "raise version and add its hash to VERSIONS");
  assert.equal(policy.version, Math.max(...Object.keys(VERSIONS).map(Number)));
});

test("what would weaken it or make it untrue is found", () => {
  const cases = [
    [(p) => p.changes.always_ask.splice(0, 1), /lost money/],
    [(p) => p.messages.push({ from: "project", to: ["project"], for: "gossip" }), /message each other/],
    [(p) => p.rules.push(p.rules[0]), /same item twice/],
    [(p) => p.rules.push({ ...p.rules[0], rule: "Another one." }), /two rules are called/],
    [(p) => p.models.push({ job: p.models[0].job, model: "opus" }), /two models for/],
    [(p) => { p.rules.at(-1).control.where = "lib/nothing.mjs"; }, /does not exist/],
    [(p) => { p.rules[0].control.where = "lib/lane.mjs"; }, /only to one that exists/],
    [(p) => { delete p.rules.at(-1).control.where; }, /only to one that exists/],
    [(p) => { p.models[0].model = "tiny"; }, /not one of/],
    [(p) => { p.mode = "loose"; }, /unknown mode/],
    [(p) => { delete p.changes; }, /no changes/],
    [(p) => { p.rules[0].rule = "Ask chan_01ABC first."; }, /is private/],
    [(p) => { p.rules[0].rule = "Write to me@example.com."; }, /is private/],
    [(p) => { p.decision = p.decision.replace("0079", "0001"); }, /decision it names does not exist/],
  ];
  for (const [edit, want] of cases) assert.match(changed(edit).join("\n"), want);
  assert.match(problems("{")[0], /not JSON/);
});

test("a schema keyword the checker does not know stops it", () => {
  assert.throws(() => violations("x", { type: "string", format: "uri" }), /does not check/);
  assert.throws(() => violations("x", { $ref: "#/$defs/none" }), /has no/);
});

test("the ledger's page names exactly the rules that the policy says it checks", () => {
  // switched off (docs/adr/0121): the code of its page is kept, and no rule may name it as its control
  const off = /^OFF = "1"$/m.test(readFileSync(new URL("../ledger/wrangler.toml", import.meta.url), "utf8"));
  assert.deepEqual(policy.rules.filter((r) => r.control.by === "ledger").map((r) => r.id), off ? [] : CHECKED);
  assert.ok(LINK.endsWith(`/${POLICY}`));
  const html = page(new Ledger(nodeStore()), Date.parse("2026-12-27T12:00:00Z"));
  for (const id of CHECKED) assert.ok(html.includes(`>${id}</a>`), id);
});

test("no agent's green pull request changes the policy: it waits for the owner", () => {
  const T = "2026-12-27T10:00:00Z", head = "a".repeat(40);
  const ask = (path, repo = "gel", more = 0) => verdict({
    pr: { url: `https://github.com/flisk-sh/${repo}/pull/1`, title: "t", body: "", headRefName: "claude/x", headRefOid: head, baseRefName: "main", createdAt: T, author: { login: "odykyi" }, labels: [], commits: [], files: [...Array.from({ length: more }, (_, i) => ({ path: `a/${i}` })), { path }], mergeable: "MERGEABLE", pushes: [{ activity_type: "branch_creation", after: head, actor: { login: "odykyi" } }] },
    repo, base: "main", runs: [{ name: "selftest", status: "completed", conclusion: "success", started_at: T, completed_at: T }], now: Date.parse(T) + 3_600_000,
  });
  assert.deepEqual(POLICY_PATHS, [POLICY, "docs/agent-policy.schema.json", "lib/agent-policy.mjs", "tests/agent-policy.test.mjs"]);
  for (const p of POLICY_PATHS) { const { verdict: v, why } = ask(p); assert.deepEqual([v, pullState(v, why)], ["skip", "owner"], p); }
  assert.equal(ask("README.md", "gel", 98).verdict, "merge");
  const long = ask("README.md", "gel", 99); // GitHub's list may be cut there
  assert.deepEqual([long.verdict, pullState(long.verdict, long.why)], ["skip", "owner"]);
  assert.equal(ask(POLICY, "learn").verdict, "merge", "only gel holds the source");
});

test("a marked copy of the policy is judged like any shared file", () => {
  const judge = (t) => run({ files: ["skills/x/agent-policy.jsonc"], read: () => t }).findings.map((f) => f.message).join();
  const copy = copyOf("agent-policy/agent-policy.jsonc", text);
  assert.equal(judge(copy), "");
  assert.match(judge(copy.replace("haiku", "opus")), /edited by hand/);
});
