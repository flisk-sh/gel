// The ledger watches the pull requests the merge job looks at (docs/adr/0053, step 5). It only watches.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Ledger } from "../ledger/engine.mjs";
import { DAY, pullState } from "../ledger/kinds.mjs";
import { nodeStore } from "../ledger/node-store.mjs";
import { page } from "../ledger/page.mjs";
import { pulls, pullsIn } from "../ledger/tell.mjs";
import { UNPROVEN } from "../lib/merge-green.mjs";

const H = 3_600_000, NOW = Date.parse("2026-12-25T04:28:00Z");
const url = (r, n) => `https://github.com/flisk-sh/${r}/pull/${n}`;
const logOf = (lines, only = "") => ["##[group]Run node scripts/pr-findings.mjs", `skip  ${url("old", 1)} from another step`, "##[group]Run node scripts/merge-green.mjs --wait \"$WAIT\"", `  ONLY: ${only}`, "##[endgroup]", ...lines].map((l) => `2026-12-25T04:28:28.1816662Z ${l}`).join("\n");
const seen = (l, at, ...list) => l.apply({ id: `pulls ${at}`, type: "pulls.seen", at, pulls: list.map(([number, verdict, why]) => ({ repo: "flisk-sh/chat", number, verdict, why, public: true })) }, at);
const at = (l, n) => l.get(`pull:flisk-sh/chat#${n}`);

test("the log of a merge run gives the last word on each pull request, and nothing from a run for a few repositories", () => {
  const lines = [`wait  ${url("chat", 5)} checks running`, `note  ${url("chat", 5)} something`, `merge ${url("chat", 5)} every check passed`, `skip  ${url("web", 7)} contributor: draft`];
  assert.deepEqual(pullsIn(logOf(lines)), [{ repo: "flisk-sh/chat", number: 5, verdict: "merge", why: "every check passed" }, { repo: "flisk-sh/web", number: 7, verdict: "skip", why: "draft" }]);
  assert.deepEqual(pullsIn(logOf(lines, "chat")), []);
  assert.deepEqual(pullsIn("GEL_PAUSE is set"), []);
});

test("a private repository, or one that cannot be read, never reaches the ledger", async () => {
  const github = async (_, path) => {
    if (path.endsWith("/jobs")) return { jobs: [{ id: 9 }] };
    if (path === "repos/flisk-sh/chat") return { private: false };
    if (path === "repos/flisk-sh/mine") return { private: true };
    throw Object.assign(new Error("no"), { status: 404 });
  };
  const event = await pulls({ id: 3, updated_at: "2026-12-25T04:28:00Z" }, { github, readLog: async () => logOf(["chat", "mine", "gone"].map((r) => `skip  ${url(r, 1)} draft`)) });
  assert.deepEqual(event.pulls.map((p) => p.repo), ["flisk-sh/chat"]);
  const l = new Ledger(nodeStore());
  assert.throws(() => l.apply({ id: "x", type: "pulls.seen", at: NOW, pulls: [{ repo: "flisk-sh/mine", number: 1, verdict: "skip", why: "draft" }] }, NOW), /not a public/);
});

test("what waits for the owner is in the inbox, is not stuck, and raises no alarm however long it takes", () => {
  const l = new Ledger(nodeStore(), { act: ["timer", "run"] });
  for (let h = 0; h < 24 * 20; h += 6) { seen(l, NOW + h * H, [1189, "skip", UNPROVEN]); l.tick(NOW + h * H); }
  const now = NOW + 24 * 20 * H - 6 * H;
  assert.deepEqual([at(l, 1189).state, at(l, 1189).cause, l.inbox().length, l.inbox()[0].at], ["owner", null, 1, NOW]);
  assert.deepEqual(l.health(now).inbox, []);
  assert.match(page(l, now), /<h1>Nothing is stalled/);
  assert.match(page(l, now), /flisk-sh\/chat#1189: GitHub/);
});

test("a pull request that nothing moves is stuck after its limit, is only reported, and is over when it moves again", () => {
  const l = new Ledger(nodeStore(), { act: ["timer", "run"] });
  for (let h = 0; h <= 25; h++) { seen(l, NOW + h * H, [1, "skip", h % 2 ? "checks failed: a" : "checks failed: a, b"], [2, "wait", "checks running"]); l.tick(NOW + h * H); }
  assert.deepEqual([at(l, 1).cause, at(l, 2).cause], ["nobody fixed it", "not merged in time"]);
  assert.deepEqual([l.commands("queued"), l.inbox()], [[], []]);
  seen(l, NOW + 26 * H, [1, "merge", "every check passed"]);
  assert.deepEqual([at(l, 1).state, at(l, 1).cause, at(l, 2).state], ["moving", null, "closed"]);
});

test("older news, an empty read and a pull request the job could not read change nothing", () => {
  const l = new Ledger(nodeStore());
  seen(l, NOW, [1, "wait", "checks running"]);
  seen(l, NOW - H, [2, "skip", "draft"]);
  l.apply({ id: "empty", type: "pulls.seen", at: NOW + 1, pulls: [] }, NOW + 1);
  seen(l, NOW + H, [1, "fail", "HTTP 502"]);
  assert.deepEqual([at(l, 1).state, at(l, 1).deadline, at(l, 2)], ["moving", NOW + 4 * H, undefined]);
});

test("when the merge job says nothing for a day, what waits for the owner is no longer taken as seen", () => {
  const l = new Ledger(nodeStore());
  seen(l, NOW, [1, "skip", "its ruleset lets only a person merge"]);
  l.tick(NOW + DAY);
  assert.equal(at(l, 1).cause, "nobody looked at it for a day");
});

// The words come from other files. A new reason there must be sorted here on purpose: is it for the owner, or for the author?
test("every reason the merge job has for leaving a pull request alone is sorted", () => {
  const FIX = ["changes requested", "merge conflict", "checks failed: ", "goes into ", "not open", "not from a fork", "not opened by a person", "more than 100", "checks are over a week old", "not every changed file", " requests changes", "GitHub says ", "required checks failed"];
  const words = ["merge-green", "merge-contributor"].flatMap((f) => [...readFileSync(new URL(`../lib/${f}.mjs`, import.meta.url), "utf8").matchAll(/skip\((["`])(.*?)\1\)/g)].map((m) => m[2].replace(/\$\{HOLD_LABEL\}/, "hold").replace(/\$\{[^{}]*(\([^)]*\))?[^{}]*\}/g, "x")));
  assert.ok(words.length > 25, String(words.length));
  assert.deepEqual(words.filter((w) => pullState("skip", w) === "blocked" && !FIX.some((f) => w.includes(f))), []);
  assert.deepEqual(words.filter((w) => pullState("skip", w) !== "blocked" && FIX.some((f) => w.includes(f))), []);
  for (const w of [UNPROVEN, "a runtime major version", "no version change found"]) assert.equal(pullState("skip", w), "owner");
});
