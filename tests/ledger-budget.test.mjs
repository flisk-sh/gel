// The ledger's own share of the storage rows that every Durable Object of the account may read in one day (docs/adr/0053).
import { test } from "node:test";
import assert from "node:assert/strict";
import { ROWS_FOR_PAGE, ROWS_PER_DAY, RowBudget } from "../ledger/budget.mjs";
import { Ledger } from "../ledger/engine.mjs";
import { nodeStore } from "../ledger/node-store.mjs";
import { wrong } from "../scripts/ledger-health.mjs";

const NOW = Date.parse("2026-12-27T20:00:00Z"), HOUR = 3_600_000;

/** Like storage.sql.exec: the cursor knows how many rows were read only after they were taken. */
function object({ store = nodeStore(), cost = 1 } = {}) {
  const asked = [];
  const rows = new RowBudget((q, ...values) => {
    asked.push(q);
    const cursor = { rowsRead: 0, toArray() { const out = store.sql(q, ...values); cursor.rowsRead = /^SELECT 1/.test(q) ? cost : 0; return out; } };
    return cursor;
  });
  const ledger = new Ledger({ ...store, sql: rows.sql });
  rows.load(NOW);
  return { rows, ledger, store, asked, read: () => rows.sql("SELECT 1") };
}

test("it rests once its share is read, and goes on after midnight UTC", () => {
  const { rows, read } = object({ cost: ROWS_FOR_PAGE });
  assert.equal(rows.spent(NOW, ROWS_FOR_PAGE), false);
  read();
  assert.deepEqual([rows.spent(NOW, ROWS_FOR_PAGE), rows.spent(NOW)], [true, false]); // visitors stop first, events go on
  read();
  assert.equal(rows.spent(NOW), true);
  assert.equal(new Date(rows.back(NOW)).toISOString(), "2026-12-28T00:01:00.000Z");
  assert.equal(rows.spent(rows.back(NOW)), false);
});

test("an object that starts again the same day goes on from what it saved, and a new day starts at nothing", () => {
  const first = object({ cost: ROWS_PER_DAY });
  first.read();
  first.rows.save(NOW);
  assert.equal(object({ store: first.store }).rows.spent(NOW), true);
  const next = object({ store: first.store });
  assert.equal(next.rows.spent(NOW + 5 * HOUR), false);
  next.rows.save(NOW + 5 * HOUR);
  assert.equal(next.ledger.meta("rows"), "2026-12-28 0");
});

test("asking whether it rests reads nothing, and a small look is not written down", () => {
  const { rows, asked, read } = object({ cost: 400 }), writes = () => asked.filter((q) => q.includes("VALUES ('rows'")).length;
  asked.length = 0;
  rows.spent(NOW);
  assert.equal(asked.length, 0);
  read(); rows.save(NOW, 1000);
  read(); rows.save(NOW, 1000);
  assert.equal(writes(), 0);
  read(); rows.save(NOW, 1000);
  assert.equal(writes(), 1);
});

test("the share leaves most of the account's 5 million rows to the other sites", () => {
  assert.ok(ROWS_FOR_PAGE < ROWS_PER_DAY && ROWS_PER_DAY <= 5_000_000 * 0.3);
});

test("the watchdog says that it rests, not that it is broken", () => {
  assert.match(wrong({ ok: false, resting: true }, NOW).join(), /share of storage rows/);
  assert.equal(wrong({ ok: false, resting: true }, NOW).length, 1);
});
