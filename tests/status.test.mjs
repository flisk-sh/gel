import { test } from "node:test";
import assert from "node:assert/strict";
import { changeRows, jobRows, markdown, runState } from "../lib/status.mjs";

const at = "2026-12-23T12:00:00Z";
const ago = (h) => new Date(Date.parse(at) - h * 3_600_000).toISOString();
const pr = (head, state, h, extra = {}) => ({ repo: "site", private: false, number: 1, url: "https://github.com/flisk-sh/site/pull/1", head, state, createdAt: ago(h), mergedAt: state === "MERGED" ? ago(h - 1) : null, conflict: false, headlines: [], ...extra });
const fixer = { name: "x", route: "own", branch: "gel/fix-x", workflow: "autofix.yml", person: false, fixer: true };
const state = (prs, { change = fixer, findings = { x: 0 }, workflow = "works" } = {}) => changeRows({ changes: [change], prs, findings, workflows: { "autofix.yml": { state: workflow }, "batch.yml": { state: workflow } }, at })[0];

test("the state of a change", () => {
  assert.equal(state([]).state, "nothing to do");
  assert.equal(state([], { findings: { x: 4 } }).state, "delivers nothing");
  assert.equal(state([pr("gel/fix-x", "OPEN", 2)]).state, "started");
  assert.equal(state([pr("gel/fix-x", "OPEN", 30)]).state, "stuck");
  assert.equal(state([pr("gel/fix-x", "OPEN", 2, { conflict: true })]).state, "stuck");
  assert.equal(state([pr("gel/fix-x", "MERGED", 3)], { findings: { x: 9 } }).state, "works");
  assert.equal(state([pr("gel/fix-x", "MERGED", 90)], { findings: { x: 9 } }).state, "stopped");
  assert.equal(state([pr("gel/fix-x", "MERGED", 90)]).state, "works", "nothing left, so it is done");
  assert.equal(state([pr("gel/fix-x", "MERGED", 3)], { workflow: "failing" }).state, "failing");
  assert.equal(state([pr("gel/fix-x", "OPEN", 30)], { change: { ...fixer, person: true } }).state, "waits for you");
  assert.equal(state([pr("gel/fix-x-other", "MERGED", 3)]).own, 0);
  assert.equal(state([], { findings: null }).findings, null, "unknown is not zero");
});

test("a fixer whose fix comes with a producer waits for the batch, and is red when that producer merges nothing", () => {
  const pin = { name: "pin", route: "batch", producer: { title: /^bump \w+$/ }, branch: "gel/bump-pin", workflow: "batch.yml", person: false };
  const row = (prs, left = 4) => changeRows({ changes: [pin, { ...fixer, workflow: "batch.yml", deliveredBy: "pin" }], prs, findings: { x: left }, workflows: { "batch.yml": { state: "works" } }, at })[1];
  const bump = (state) => pr("gel/batch", state, 3, { headlines: ["bump abc"] });
  assert.equal(row([bump("MERGED")]).state, "waits for the batch");
  assert.equal(row([bump("MERGED")]).findings, 4, "the findings stay on the page");
  assert.equal(row([bump("MERGED")], 0).state, "nothing to do");
  assert.equal(row([]).state, "delivers nothing");
  assert.equal(row([bump("CLOSED")]).state, "delivers nothing");
  assert.equal(row([pr("gel/batch", "MERGED", 3, { headlines: ["icons"] })]).state, "delivers nothing");
});

test("a batch change is counted in the batch and alone", () => {
  const change = { name: "pin", route: "batch", producer: { title: /^bump \w+$/ }, branch: "gel/bump-pin", workflow: "batch.yml", person: false };
  const row = state([pr("gel/batch", "MERGED", 3, { headlines: ["bump abc", "icons"] }), pr("gel/batch", "MERGED", 3, { headlines: ["icons"] }), pr("gel/bump-pin", "MERGED", 3), pr("gel/bump-pin", "CLOSED", 3)], { change });
  assert.deepEqual([row.batch, row.own, row.closed], [1, 1, 1]);
});

test("a workflow: cancelled runs say nothing, a new one is not broken, a late one is", () => {
  const run = (conclusion, h) => ({ conclusion, at: ago(h), url: "u" });
  assert.equal(runState([]).state, "never ran");
  assert.equal(runState([], { isNew: true }).state, "not run yet");
  assert.equal(runState([run("skipped", 1)]).state, "nothing to do");
  const bad = runState([run("cancelled", 1), run("failure", 2), run("startup_failure", 3), run("success", 4)]);
  assert.deepEqual([bad.state, bad.failures, bad.lastGood], ["failing", 2, ago(4)]);
  assert.equal(runState([run("failure", 2)]).lastGood, null);
  assert.equal(runState([run("success", 2)], { overdue: true }).state, "late");
});

test("the page puts problems first and never names a private repository", () => {
  const changes = changeRows({ changes: [{ ...fixer, name: "a", branch: "gel/fix-a" }, fixer], prs: [pr("gel/fix-a", "MERGED", 3), pr("gel/fix-x", "OPEN", 30, { private: true, repo: "secret-repo", url: "https://github.com/flisk-sh/secret-repo/pull/9" })], findings: null, workflows: { "autofix.yml": { state: "works" } }, at });
  const jobs = jobRows({ "gel.yml": { kind: "called" }, "w.yml": { kind: "watch", does: "watches" } }, { "w.yml": runState([{ conclusion: "failure", at, url: "u" }]) });
  const page = { at, days: 7, batch: { prs: 2, single: 1 }, changes, jobs };
  const md = markdown(page);
  assert.ok(md.indexOf("`x`") < md.indexOf("`a`"));
  assert.match(md, /\*\*2 things need a fix, 0 wait for you, 0 stopped with 0 findings left, 1 fine\.\*\*/);
  assert.match(md, /1 private/);
  assert.doesNotMatch(md + JSON.stringify(page), /secret-repo/);
});
