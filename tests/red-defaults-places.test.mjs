// A course report and another Trace group each have one of the fixer's four places (docs/adr/0048, point 9).
import { test } from "node:test";
import assert from "node:assert/strict";
import { inTurn } from "../lib/red-defaults.mjs";

const check = (repo) => ({ repo, failing: ["ci"] });
const trace = (repo, app = "chat") => ({ repo, failing: [`Trace group 0123456789abcdef: ${app} /x error, 1 events.${app === "course" ? " Translate: step translate failed, a learner says. The lab's command is in flisk-sh/learn, content/labs." : ""}`.replace(": course ", ": learn ")] });
const runs = Array.from({ length: 48 }, (_, i) => new Date(Date.parse("2026-12-24T03:20:00Z") + i * 6 * 3_600_000).toISOString()); // when the fixer runs

test("the list of 2026-12-24, 23:23 UTC: four red checks no longer keep the course report from the 03:20 UTC run", () => {
  const list = [...["flisk-template-analog", "pages", "badges", "browser"].map(check), ...["bot", "flisk-inference", "chat", "grow"].map((r) => trace(r)), trace("translate", "course")];
  const { red, waiting } = inTurn(list, "2026-12-25T02:50:00Z");
  assert.equal(red[2].repo, "translate");
  assert.equal(waiting.length, 2);
});

test("many red checks leave a place to each kind of Trace group, and every check still gets its turn", () => {
  for (let n = 4; n <= 24; n++) {
    const list = [trace("t/a"), trace("t/course", "course"), ...Array.from({ length: n }, (_, i) => check(`o/${i}`))];
    const handled = new Set();
    for (const at of runs) {
      const { red, waiting } = inTurn(list, at);
      // In list order or red checks first: the last two places are Trace groups either way.
      assert.deepEqual(red.map((r) => r.repo.startsWith("t/")), [false, false, true, true]);
      assert.equal(new Set([...red, ...waiting]).size, list.length, "nothing is lost");
      for (const r of red.slice(0, 4)) handled.add(r.repo);
    }
    assert.equal(handled.size, list.length, `${n} red checks`);
  }
});

test("one kind of Trace group leaves three places to the red checks", () => {
  const list = [trace("t/a"), trace("t/b"), ...Array.from({ length: 5 }, (_, i) => check(`o/${i}`))];
  assert.deepEqual(inTurn(list, runs[0]).red.map((r) => r.repo.startsWith("t/")), [false, false, false, true, true]);
});

test("without a Trace group no red check is held back", () => {
  const list = Array.from({ length: 9 }, (_, i) => check(`o/${i}`));
  const { red, waiting } = inTurn(list, runs[0]);
  assert.equal(red.length, 9);
  assert.deepEqual(waiting, []);
});
