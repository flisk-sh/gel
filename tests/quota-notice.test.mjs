import { test } from "node:test";
import assert from "node:assert/strict";
import { NEARLY, notice, runsOut } from "../lib/quota-watch.mjs";

const at = (h) => new Date(`2026-12-25T${h}:00Z`);
const three = (n) => [n, n, n];

test("the hour the limit is reached follows from the last three hours", () => {
  assert.equal(runsOut(90_000, three(2500), at("16:00")).toISOString(), "2026-12-25T20:00:00.000Z");
  assert.equal(runsOut(40_000, three(2000), at("12:00")), null);
  assert.deepEqual(runsOut(100_001, three(2500), at("16:00")), at("16:00"));
});
test("the owner is told once when the pace passes the limit, and once more when it is nearly used up", () => {
  const early = notice({ used: 17_000 }, three(6000), at("05:32"));
  assert.match(early, /@odykyi: 17,000 of today's 100,000/);
  assert.match(early, /run out at about \d\d:\d\d UTC/);
  assert.equal(notice({ used: 25_000 }, three(6000), at("06:32"), [early]), null);
  const late = notice({ used: NEARLY }, three(6000), at("14:32"), [early]);
  assert.ok(late);
  assert.equal(notice({ used: 95_000 }, three(6000), at("15:32"), [early, late]), null);
  assert.equal(notice({ used: 80_000 }, three(6000), at("15:32"), [late]), null);
});
test("the next day starts again", () => {
  const early = notice({ used: 17_000 }, three(6000), at("05:32"));
  assert.ok(notice({ used: 17_000 }, three(6000), new Date("2026-12-26T05:32:00Z"), [early]));
});
test("a jump of one Worker, or a missing list, on a day with room mentions nobody", () => {
  assert.equal(notice({ used: 30_000 }, three(2000), at("10:00")), null);
});
test("nearly used up but lasting until midnight is quiet, and a faster pace after it is not", () => {
  assert.equal(notice({ used: 86_000 }, three(2000), at("20:00")), null);
  assert.match(notice({ used: 88_000 }, three(9000), at("21:00")), /run out at about 22:20 UTC/);
});
