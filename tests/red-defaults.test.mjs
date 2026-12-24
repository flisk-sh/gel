import { test } from "node:test";
import assert from "node:assert/strict";
import { redRuns } from "../lib/red-defaults.mjs";

const run = (name, conclusion, extra = {}) => ({ name, status: "completed", conclusion, started_at: "2026-12-20T10:00:00Z", app: { slug: "github-actions" }, ...extra });

test("a failed or timed out check makes the branch red", () => {
  assert.deepEqual(redRuns([run("ci", "failure"), run("lint", "timed_out"), run("ok", "success")], { isPrivate: false }), ["ci", "lint"]);
});

test("only the newest run of a name counts", () => {
  assert.deepEqual(redRuns([run("ci", "failure"), run("ci", "success", { started_at: "2026-12-20T11:00:00Z" })], { isPrivate: false }), []);
});

test("a cancelled run is red and named so; skipped and unfinished runs are not red", () => {
  assert.deepEqual(redRuns([run("a", "cancelled"), run("b", "skipped"), { name: "c", status: "in_progress", conclusion: null }], { isPrivate: false }), ["a (cancelled)"]);
});

test("a check that never started (billing) and SonarCloud on a private repository are not red", () => {
  const billing = run("ci", "failure", { annotations: [{ message: "The job was not started because recent account payments have failed" }] });
  const sonar = run("SonarCloud Code Analysis", "failure", { app: { slug: "sonarqubecloud" } });
  assert.deepEqual(redRuns([billing, sonar], { isPrivate: true }), []);
  assert.deepEqual(redRuns([sonar], { isPrivate: false }), ["SonarCloud Code Analysis"]);
});

import { updateHistory, reportMarkdown } from "../lib/red-defaults.mjs";

test("history keeps the first red date and marks a repository fixed once it is green", () => {
  const t1 = "2026-12-20T10:00:00Z", t2 = "2026-12-20T13:00:00Z", t3 = "2026-12-20T16:00:00Z";
  let h = updateHistory({}, [{ repo: "o/a", failing: ["ci"] }, { repo: "o/b", failing: ["sonar"] }], t1);
  h = updateHistory(h, [{ repo: "o/a", failing: ["ci"] }], t2, () => "https://x/pr/1");
  assert.equal(h["o/a"].since, t1);
  assert.equal(h["o/a"].fixedAt, undefined);
  assert.equal(h["o/b"].fixedAt, t2);
  assert.equal(h["o/b"].pr, "https://x/pr/1");
  h = updateHistory(h, [{ repo: "o/b", failing: ["sonar"] }], t3);
  assert.equal(h["o/b"].since, t3, "red again after a fix starts a new red period");
  assert.equal(h["o/b"].fixedAt, undefined);
});

test("the report lists fixed and still red repositories", () => {
  const md = reportMarkdown({ "o/a": { since: "2026-12-20T10:00:00Z", failing: ["ci"], fixedAt: "2026-12-20T13:00:00Z", pr: "https://x/1" }, "o/b": { since: "2026-12-20T10:00:00Z", failing: ["sonar"] } }, "2026-12-20T14:00:00Z");
  assert.match(md, /1 fixed, 1 still red/);
  assert.match(md, /\| o\/a \| ci \|.*https:\/\/x\/1/);
  assert.match(md, /\| o\/b \| sonar \|/);
});

import { billingBlocked } from "../lib/red-defaults.mjs";

test("a job GitHub never started because of billing is blocked, not red", () => {
  const run = { name: "build-test", status: "completed", conclusion: "failure", started_at: "2026-12-20T10:00:00Z", annotations: [{ message: "The job was not started because recent account payments have failed or your spending limit needs to be increased." }] };
  assert.equal(billingBlocked(run), true);
  assert.deepEqual(redRuns([run], { isPrivate: false }), []);
  assert.equal(billingBlocked({ ...run, annotations: [{ message: "tests failed" }] }), false);
});

test("the report names the repositories blocked by billing", () => {
  assert.match(reportMarkdown({}, "2026-12-20T14:00:00Z", [{ repo: "o/x", checks: ["build-test"] }]), /Blocked by GitHub billing[\s\S]*o\/x: build-test/);
});

test("an old failure stays red beside a newer suite's pass of the same name, as GitHub shows it", () => {
  assert.deepEqual(redRuns([run("collect", "failure", { check_suite: { id: 1 } }), run("collect", "success", { check_suite: { id: 2 }, started_at: "2026-12-20T11:00:00Z" })], { isPrivate: false }), ["collect"]);
});

import { sonarBlocked } from "../lib/red-defaults.mjs";

test("a cancelled or failed SonarCloud analysis of a private repository is reported, not handed to the fixer", () => {
  const sonar = (conclusion) => run("SonarCloud Code Analysis", conclusion, { app: { slug: "sonarqubecloud" } });
  for (const c of ["cancelled", "failure"]) assert.deepEqual(sonarBlocked([sonar(c)], { isPrivate: true }), ["SonarCloud Code Analysis"]);
  assert.deepEqual(sonarBlocked([sonar("success")], { isPrivate: true }), []);
  assert.deepEqual(sonarBlocked([sonar("failure")], { isPrivate: false }), []);
  const md = reportMarkdown({}, "2026-12-20T14:00:00Z", [], [{ repo: "o/p", checks: ["SonarCloud Code Analysis"] }]);
  assert.match(md, /0 still red, 1 red from the SonarCloud plan/);
  assert.match(md, /o\/p: SonarCloud Code Analysis/);
});

import { running, inTurn, besideRepair } from "../lib/red-defaults.mjs";

test("a failed commit status is red, a pending one is not", () => {
  assert.deepEqual(redRuns([], { isPrivate: false, statuses: [{ context: "render", state: "error" }, { context: "x", state: "pending" }] }), ["render"]);
});

test("a repository whose checks are still running is not marked fixed", () => {
  assert.equal(running([{ name: "ci", status: "in_progress", conclusion: null }]), true);
  assert.equal(running([], [{ state: "pending" }]), true);
  assert.equal(running([], [{ state: "success" }]), false);
  const h = updateHistory({ "o/a": { since: "2026-12-20T10:00:00Z", failing: ["ci"] } }, [], "2026-12-20T11:00:00Z", undefined, new Set(["o/a"]));
  assert.equal(h["o/a"].fixedAt, undefined);
});

const check = (repo) => ({ repo, failing: ["ci"] });
const trace = (repo, app = "chat") => ({ repo, failing: [`Trace group 0123456789abcdef: ${app} /x error, 1 events`] });
const runs = Array.from({ length: 48 }, (_, i) => new Date(Date.parse("2026-12-24T03:20:00Z") + i * 6 * 3_600_000).toISOString()); // when the fixer runs

test("over its runs the fixer reaches every red check, whatever the length of the list", () => {
  for (let n = 1; n <= 24; n++) {
    const list = Array.from({ length: n }, (_, i) => check(`o/${i}`));
    const handled = new Set(runs.flatMap((at) => inTurn(list, at).slice(0, 4).map((r) => r.repo)));
    assert.equal(handled.size, n, `${n} repositories`);
  }
});

test("Trace groups get their turn behind three red checks", () => {
  for (let n = 1; n <= 12; n++) {
    const list = [...Array.from({ length: n }, (_, i) => trace(`t/${i}`)), check("o/a"), check("o/b"), check("o/c")];
    const handled = new Set(runs.flatMap((at) => inTurn(list, at).slice(0, 4).map((r) => r.repo)));
    assert.equal([...handled].filter((r) => r.startsWith("t/")).length, n, `${n} groups`);
  }
});

test("neither course reports nor other Trace groups keep the other kind waiting for ever", () => {
  for (let c = 1; c <= 6; c++) for (let n = 1; n <= 6; n++) {
    const list = [check("o/a"), check("o/b"), check("o/c"), ...Array.from({ length: c }, (_, i) => trace(`t/course${i}`, "learn")), ...Array.from({ length: n }, (_, i) => trace(`t/${i}`))];
    const handled = new Set(runs.slice(0, 12).flatMap((at) => inTurn(list, at).slice(0, 4).map((r) => r.repo))); // three days
    assert.equal(handled.size, list.length, `${c} course reports, ${n} other groups`);
  }
});

test("red checks come first, then a course report on every second run; nothing is lost", () => {
  const both = { repo: "o/both", failing: [...trace("x").failing, "ci"] };
  const list = [trace("t/a"), trace("t/b"), trace("t/course", "learn"), check("o/a"), both];
  let front = 0;
  for (const at of runs) {
    const order = inTurn(list, at).map((r) => r.repo);
    assert.deepEqual(new Set(order.slice(0, 2)), new Set(["o/a", "o/both"]));
    if (order[2] === "t/course") front++;
    assert.equal(new Set(order).size, 5);
  }
  assert.equal(front, runs.length / 2);
  assert.deepEqual(inTurn([], runs[0]), []);
});

test("an open CI repair holds back the red checks of its repository, not its Trace groups", () => {
  assert.deepEqual(besideRepair(["ci", ...trace("x").failing]), trace("x").failing);
  assert.deepEqual(besideRepair(["ci"]), []);
});
