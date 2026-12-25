// Every entry of the fix list gets its turn (docs/adr/0048, point 9). On 2026-12-24 the fixer never reached the bug a course reported.
import { test } from "node:test";
import assert from "node:assert/strict";
import { inTurn, besideRepair } from "../lib/red-defaults.mjs";

const check = (repo) => ({ repo, failing: ["ci"] });
const trace = (repo, app = "chat") => ({ repo, failing: [`Trace group 0123456789abcdef: ${app} /x error, 1 events`] });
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
    const list = [check("o/a"), check("o/b"), check("o/c"), ...Array.from({ length: c }, (_, i) => trace(`t/course${i}`, "learn")), ...Array.from({ length: n }, (_, i) => trace(`t/${i}`))];
    const handled = new Set(runs.slice(0, 12).flatMap((at) => inTurn(list, at).red.slice(0, 4).map((r) => r.repo))); // three days
    assert.equal(handled.size, list.length, `${c} course reports, ${n} other groups`);
  }
});

test("red checks come first, then a course report on every second run; nothing is lost", () => {
  const both = { repo: "o/both", failing: [...trace("x").failing, "ci"] };
  const list = [trace("t/a"), trace("t/b"), trace("t/course", "learn"), check("o/a"), both];
  let front = 0;
  for (const at of runs) {
    const order = inTurn(list, at).red.map((r) => r.repo);
    assert.deepEqual(new Set(order.slice(0, 2)), new Set(["o/a", "o/both"]));
    if (order[2] === "t/course") front++;
    assert.equal(new Set(order).size, 5);
  }
  assert.equal(front, runs.length / 2);
  assert.deepEqual(inTurn([], runs[0]), { red: [], waiting: [] });
});

test("many red checks leave one of the four places to a Trace group, and every check still gets its turn", () => {
  for (let n = 4; n <= 24; n++) {
    const list = [trace("t/a"), trace("t/course", "learn"), ...Array.from({ length: n }, (_, i) => check(`o/${i}`))];
    const handled = new Set();
    for (const at of runs) {
      const { red, waiting } = inTurn(list, at);
      // In list order or red checks first: the fourth place is a Trace group either way.
      assert.deepEqual(red.map((r) => r.repo.startsWith("t/")), [false, false, false, true, true]);
      assert.equal(new Set([...red, ...waiting]).size, list.length, "nothing is lost");
      for (const r of red.slice(0, 4)) handled.add(r.repo);
    }
    assert.equal(handled.size, list.length, `${n} red checks`);
  }
});

test("without a Trace group no red check is held back", () => {
  const list = Array.from({ length: 9 }, (_, i) => check(`o/${i}`));
  const { red, waiting } = inTurn(list, runs[0]);
  assert.equal(red.length, 9);
  assert.deepEqual(waiting, []);
});

test("an open CI repair holds back the red checks of its repository, not its Trace groups", () => {
  assert.deepEqual(besideRepair(["ci", ...trace("x").failing]), trace("x").failing);
  assert.deepEqual(besideRepair(["ci"]), []);
});
