// One of the fixer's four places belongs to a Trace group (docs/adr/0048, point 9).
import { test } from "node:test";
import assert from "node:assert/strict";
import { inTurn } from "../lib/red-defaults.mjs";

const check = (repo) => ({ repo, failing: ["ci"] });
const trace = (repo, app = "chat") => ({ repo, failing: [`Trace group 0123456789abcdef: ${app} /x error, 1 events`] });
const runs = Array.from({ length: 48 }, (_, i) => new Date(Date.parse("2026-12-24T03:20:00Z") + i * 6 * 3_600_000).toISOString()); // when the fixer runs

test("the list of 2026-12-24, 23:23 UTC: four red checks no longer keep the course report from the 03:20 UTC run", () => {
  const list = [...["flisk-template-analog", "pages", "badges", "browser"].map(check), ...["bot", "flisk-inference", "chat", "grow"].map((r) => trace(r)), trace("translate", "learn")];
  const { red, waiting } = inTurn(list, "2026-12-25T02:50:00Z");
  assert.equal(red[3].repo, "translate");
  assert.equal(waiting.length, 1);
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
