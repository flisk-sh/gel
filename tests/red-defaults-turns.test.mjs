// Every entry of the fix list gets its turn (docs/adr/0048, point 9). On 2026-12-24 the fixer never reached the bug a course reported.
import { test } from "node:test";
import assert from "node:assert/strict";
import { BEST } from "../lib/best-sites.mjs";
import { counted, inTurn, besideRepair } from "../lib/red-defaults.mjs";

const check = (repo) => ({ repo, failing: ["ci"] });
const trace = (repo, app = "chat") => ({ repo, failing: [`Trace group 0123456789abcdef: ${app} /x error, 1 events.${app === "course" ? " Translate: step translate failed, a learner says. The lab's command is in flisk-sh/learn, content/labs." : ""}`.replace(": course ", ": learn ")] });
const runs = Array.from({ length: 48 }, (_, i) => new Date(Date.parse("2026-12-24T03:20:00Z") + i * 6 * 3_600_000).toISOString()); // when the fixer runs

test("over its runs the fixer reaches every red check, whatever the length of the list", () => {
  for (let n = 1; n <= 24; n++) {
    const list = Array.from({ length: n }, (_, i) => check(`o/${i}`));
    const handled = new Set(runs.flatMap((at) => inTurn(list, at).red.slice(0, 4).map((r) => r.repo)));
    assert.equal(handled.size, n, `${n} repositories`);
  }
});

test("Trace groups get their turn behind three red checks", () => {
  for (let n = 1; n <= 12; n++) {
    const list = [...Array.from({ length: n }, (_, i) => trace(`t/${i}`)), check("o/a"), check("o/b"), check("o/c")];
    const handled = new Set(runs.flatMap((at) => inTurn(list, at).red.slice(0, 4).map((r) => r.repo)));
    assert.equal([...handled].filter((r) => r.startsWith("t/")).length, n, `${n} groups`);
  }
});

test("neither course reports nor other Trace groups keep the other kind waiting for ever", () => {
  for (let c = 1; c <= 6; c++) for (let n = 1; n <= 6; n++) {
    const list = [check("o/a"), check("o/b"), check("o/c"), ...Array.from({ length: c }, (_, i) => trace(`t/course${i}`, "course")), ...Array.from({ length: n }, (_, i) => trace(`t/${i}`))];
    const handled = new Set(runs.slice(0, 12).flatMap((at) => inTurn(list, at).red.slice(0, 4).map((r) => r.repo))); // three days
    assert.equal(handled.size, list.length, `${c} course reports, ${n} other groups`);
  }
});

test("red checks come first, then a course report, then another Trace group; nothing is lost", () => {
  const both = { repo: "o/both", failing: [...trace("x").failing, "ci"] };
  const list = [trace("t/a"), trace("t/b"), trace("t/course", "course"), check("o/a"), both];
  for (const at of runs) {
    const order = inTurn(list, at).red.map((r) => r.repo);
    assert.deepEqual(new Set(order.slice(0, 2)), new Set(["o/a", "o/both"]));
    assert.equal(order[2], "t/course");
    assert.equal(new Set(order).size, 5);
  }
  assert.deepEqual(inTurn([], runs[0]), { red: [], waiting: [] });
});

test("an open CI repair holds back the red checks of its repository, not its Trace groups", () => {
  assert.deepEqual(besideRepair(["ci", ...trace("x").failing]), trace("x").failing);
  assert.deepEqual(besideRepair(["ci"]), []);
});

test("what a search engine misses takes its turn after what is broken, and cannot be starved", () => {
  const entry = (repo, ...failing) => ({ repo, failing });
  const line = "Live site https://s.flisk.si/: for search engines, its front page lacks: og:image.";
  const unfound = (n) => entry(`seo${n}`, line);
  const broken = (n) => entry(`red${n}`, "CI passed");
  const at = "2026-12-28T00:00:00Z";
  const many = inTurn([unfound(1), unfound(2), unfound(3), ...[1, 2, 3, 4, 5].map(broken)], at);
  assert.equal(many.red.length, 4);
  assert.deepEqual(many.red.map((r) => r.repo.slice(0, 3)), ["red", "red", "red", "seo"]);
  const quiet = inTurn([broken(1), unfound(1), unfound(2), unfound(3), unfound(4), unfound(5)], at);
  assert.deepEqual(quiet.red.map((r) => r.repo.slice(0, 3)), ["red", "seo", "seo", "seo"]);
  assert.equal(quiet.waiting.length, 2);
  // missing search tags alone do not make a repository red in the report
  assert.deepEqual(counted([line, "CI passed"]), ["CI passed"]);
  assert.deepEqual(counted([line]), []);
  // what a visitor misses waits with it, in the same place
  assert.deepEqual(counted([line, `Live site https://s.flisk.si/: ${BEST}: a way back.`]), []);
  // a repository with a Trace group as well keeps the Trace group's place
  const traced = entry("traced", line, "Trace group 0123456789abcdef: x");
  assert.equal(inTurn([traced, ...[1, 2, 3, 4, 5].map(broken)], at).red.at(-1).repo, "traced");
});
