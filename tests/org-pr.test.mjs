// The rules every org job keeps. A new job that breaks one fails here, so nobody has to remember them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { handMade, makeSettle } from "../lib/org-pr.mjs";
import { RETRY, ORG_JOBS } from "../lib/merge-green.mjs";

const scripts = readdirSync(new URL("../scripts/", import.meta.url)).filter((f) => f.endsWith(".mjs")).map((f) => [f, readFileSync(new URL(`../scripts/${f}`, import.meta.url), "utf8")]);

test("a job that force-updates a branch checks it for hand commits first", () => {
  // autofix rebuilds only PRs whose commits are all its own (lib/stale-pr.mjs); mcp-promote resets a branch with no open PR
  const own = ["autofix.mjs", "mcp-promote.mjs"];
  const bad = scripts.filter(([f, text]) => !own.includes(f) && /\bsha\b[^{}\n]*, force: true|"push"[^\n]*"--force"/.test(text) && !/\b(heldByHand|handMade)\(/.test(text));
  assert.deepEqual(bad.map(([f]) => f), []);
});

test("no job arms auto-merge, except the revert of a broken MCP fix", () => {
  // the revert must land at once, on the required checks
  const bad = scripts.filter(([f, text]) => f !== "mcp-verify.mjs" && text.includes('"--auto"'));
  assert.deepEqual(bad.map(([f]) => f), []);
});

test("every branch an org job hands to the merge job is one it merges", () => {
  for (const [f, text] of scripts) {
    if (!/makeSettle\(|disarm\(/.test(text)) continue;
    const branches = [...text.matchAll(/const (?:BRANCH|PROMOTE|REFRESH) = "([^"]+)"/g)].map((m) => m[1]);
    assert.ok(branches.length, f);
    for (const b of branches) assert.ok(ORG_JOBS.includes(b), `${f}: ${b}`);
  }
});

test("the merge job's own retry commit does not count as a hand commit, and a title may change from run to run", () => {
  const commit = (login, message) => ({ author: { login }, commit: { message } });
  const title = /^chore\(gel\): bump pin to [0-9a-f]+$/;
  assert.equal(handMade([commit("bot", "chore(gel): bump pin to abc1234"), commit("bot", RETRY)], "bot", title), false);
  assert.equal(handMade([commit("bot", "chore(gel): bump pin to abc1234"), commit("bot", "fix by hand")], "bot", title), true);
  assert.equal(handMade([commit("someone", RETRY)], "bot", title), true);
});

test("the conflict job's merge commit is not a hand commit, a person's merge is", () => {
  const title = /^chore\(gel\): bump pin to [0-9a-f]+$/;
  const merge = (name, message) => ({ author: null, commit: { author: { name }, message } });
  const bump = { author: { login: "bot" }, commit: { message: "chore(gel): bump pin to abc1234" } };
  assert.equal(handMade([bump, merge("GEL autofix", "Merge main (GEL)")], "bot", title), false);
  assert.equal(handMade([bump, merge("GEL autofix", "Merge main, resolving a.js, b.js (GEL)")], "bot", title), false);
  assert.equal(handMade([bump, merge("Someone", "Merge main (GEL)")], "bot", title), true);
  assert.equal(handMade([bump, merge("GEL autofix", "fix: something")], "bot", title), true);
});

test("one job moves the GEL pin: no other script writes it (ADR 0033)", () => {
  assert.deepEqual(scripts.filter(([, text]) => /\bbumpPin\(/.test(text)).map(([f]) => f), []);
});

test("settling an org PR takes auto-merge off and merges nothing", () => {
  const calls = [], tally = { waiting: 0 };
  makeSettle({ gh: (...a) => calls.push(a.join(" ")), tally, log: () => {} })("o/r", "main", "u");
  assert.deepEqual(calls, ["pr merge u --disable-auto"]);
  assert.equal(tally.waiting, 1);
});
