// ADR 0082, part 4: a limit for each set, and a reason for each new check.
import { test } from "node:test";
import assert from "node:assert/strict";
import { CARDS, GUARD_NAMES, reportsByItself } from "../lib/guards.mjs";
import { BEFORE, LIMITS, budget, wayIn } from "../lib/budget.mjs";
import { reportNewGuards } from "../lib/bump-pin.mjs";

const cards = Object.values(CARDS);
const seen = ["https://github.com/a/one/pull/1", "https://github.com/a/two/pull/2"];
const fresh = (n, more = {}) => ({ name: `new-${n}`, set: "core", guard: "secrets", kinds: ["any"], level: "report", because: { seen }, replay: [{}], ...more });

test("the guards of today are within the budget", () => {
  assert.deepEqual(budget(cards).problems, []);
  for (const c of cards) assert.ok(/^[a-z-]+$/.test(c.set) && /^[a-z-]+$/.test(c.guard), c.name);
});

test("a guard is in one set only", () => {
  const sets = new Map();
  for (const c of cards) { assert.equal(sets.get(c.guard) ?? c.set, c.set, c.guard); sets.set(c.guard, c.set); }
});

test("one check or one guard over the limit fails", () => {
  const mine = cards.filter((c) => c.set === "core").length;
  const fill = (n) => Array.from({ length: n }, (_, i) => fresh(i));
  assert.deepEqual(budget([...cards, ...fill(LIMITS.core.checks - mine)]).problems, []);
  assert.match(budget([...cards, ...fill(LIMITS.core.checks - mine + 1)]).problems.join(), /core has 101 checks and may have 100/);
  const guards = Array.from({ length: LIMITS.house.guards + 1 }, (_, i) => fresh(i, { set: "acme", guard: `g${i}` }));
  assert.match(budget(guards).problems.join(), /acme has 7 guards and may have 6/);
});

test("a new check needs two repositories or a risk", () => {
  assert.equal(wayIn(fresh(1)), null);
  assert.equal(wayIn(fresh(1, { because: { risk: "key", how: "the key is in the address" } })), null);
  for (const because of [undefined, "SonarCloud has a rule for it", { seen: [seen[0], "https://github.com/a/one/pull/9"] }, { risk: "style", how: "x" }, { risk: "key" }, { seen: ["a", "b"] }])
    assert.match(wayIn(fresh(1, { because })) ?? "", /two repositories/, JSON.stringify(because));
});

test("a new check starts as report, and cannot call itself old", () => {
  assert.match(budget([fresh(1, { level: undefined })]).problems.join(), /starts with "level": "report"/);
  assert.match(budget([...cards, fresh(1, { because: BEFORE })]).problems.join(), /94 checks say/);
});

test("the pin bump writes no line for a check that reports by itself", () => {
  const old = [{ guards: ["a"], unlistedBlocks: true, readsInputs: true }];
  assert.deepEqual(reportNewGuards('{"mode":"block"}', ["a", "b", "c"], old, [], (g) => g === "c").added, ["b"]);
  assert.equal(reportNewGuards('{"mode":"block"}', ["a", "c"], old, [], (g) => g === "c"), null);
  assert.equal(GUARD_NAMES.some((g) => CARDS[g].because !== BEFORE && !reportsByItself(g)), false);
});
