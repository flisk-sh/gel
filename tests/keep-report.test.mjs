// What may go (ADR 0090). Pure: no GitHub.
import { test } from "node:test";
import assert from "node:assert/strict";
import { addMonth, markdown, mayGo, tally } from "../lib/keep-report.mjs";
import { CARDS } from "../lib/guards.mjs";

const result = (guard, more = {}) => ({ guard, level: "report", pass: true, findings: 0, ...more });
const card = (name, more = {}) => ({ name, ...more });

test("a month counts repositories and findings, and a check that did not apply is not counted as applied", () => {
  const t = tally([
    { repo: "a", record: { results: [result("docker", { applies: false }), result("links", { findings: 2, pass: false })] } },
    { repo: "a", record: { results: [result("links")] } },
    { repo: "b", record: { results: [result("docker"), result("links", { findings: 1, pass: false })] } },
  ]);
  assert.deepEqual(t, { docker: { ran: 2, applied: 1, findings: 0 }, links: { ran: 2, applied: 2, findings: 3 } });
});

const look = (day, applied, findings) => ({ day, checks: { x: { ran: 3, applied, findings } } });

test("quiet counts only after 90 days of looks, and one finding in them keeps a check", () => {
  const quiet = [look("2027-01-01", 3, 0), look("2027-02-01", 3, 0), look("2027-03-01", 3, 0)];
  assert.deepEqual(mayGo(quiet, [card("x")]), []);
  const long = [...quiet, look("2027-04-02", 3, 0)];
  assert.deepEqual(mayGo(long, [card("x")]), [{ check: "x", why: "found nothing for 90 days" }]);
  assert.deepEqual(mayGo(long.map((h) => ({ ...h, checks: { x: { ...h.checks.x, applied: 0 } } })), [card("x")])[0].why, "applied nowhere for 90 days");
  assert.deepEqual(mayGo([...long, look("2027-05-02", 3, 1)], [card("x")]), []);
  for (const kept of [card("x", { keep: "key" }), card("x", { because: { risk: "data" } })]) assert.deepEqual(mayGo(long, [kept]), []);
});

test("a check that was wrong too often may go, kept or not; four judged findings say nothing", () => {
  const labels = (wrong, real) => [...Array(wrong).fill({ guard: "x", verdict: "false" }), ...Array(real).fill({ guard: "x", verdict: "real" })];
  const history = [look("2027-01-01", 3, 9)];
  assert.match(mayGo(history, [card("x", { keep: "key" })], labels(2, 3))[0].why, /2 of 5 judged/);
  assert.deepEqual(mayGo(history, [card("x")], labels(1, 4)), []);
  assert.deepEqual(mayGo(history, [card("x")], labels(4, 0)), []);
});

test("one entry a month", () => {
  const h = addMonth(addMonth([], "2027-01-01", { a: 1 }), "2027-01-20", { a: 2 });
  assert.deepEqual(h, [{ day: "2027-01-20", checks: { a: 2 } }]);
});

test("the report lists every check and names no repository", () => {
  const history = [{ day: "2027-01-01", checks: tally([{ repo: "secret-repo", record: { results: [result("secret-scan")] } }]) }];
  const md = markdown(history, Object.values(CARDS), [], { day: "2027-01-01", repos: 1 });
  assert.equal(md.includes("secret-repo"), false);
  for (const n of Object.keys(CARDS)) assert.ok(md.includes(`| ${n} |`), n);
  for (const [n, c] of Object.entries(CARDS)) if (c.keep) assert.ok(["key", "access", "data"].includes(c.keep), n);
});
