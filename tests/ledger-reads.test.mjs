// The ledger may not walk through a whole table for one event. On 2026-12-26 it did, and used up the 5 million rows that every Durable Object of
// the account may read in one day (docs/adr/0053). SQLite says for each question how it would answer it, so the plans are what is tested.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Ledger, KEEP } from "../ledger/engine.mjs";
import { DAY } from "../ledger/kinds.mjs";
import { nodeStore } from "../ledger/node-store.mjs";
import { page } from "../ledger/page.mjs";

const NOW = Date.parse("2026-12-26T18:00:00Z"), MIN = 60_000;
const run = (n, status, at, more = {}) => ({ id: `run ${n} ${status}`, type: "run.seen", run: `${n}.1`, repo: "flisk-sh/gel", workflow: "merge-green.yml", status, created: at, at, public: true, ...more });

/** A ledger that notes every question whose plan walks through a table. */
function watched() {
  const store = nodeStore(), walks = new Set(), asked = new Set();
  const sql = (q, ...values) => {
    if (/^(SELECT|UPDATE|DELETE)/.test(q) && !asked.has(q)) {
      asked.add(q);
      for (const { detail } of store.sql(`EXPLAIN QUERY PLAN ${q}`, ...values))
        // the inbox holds only what waits for the owner, and the newest 200 audit lines are a fixed number
        if (/^SCAN /.test(detail) && !/^SCAN (i|a|inbox)\b/.test(detail) && !(/^SCAN audit/.test(detail) && /LIMIT/.test(q))) walks.add(`${detail}: ${q}`);
    }
    return store.sql(q, ...values);
  };
  return { ledger: new Ledger({ ...store, sql }, { act: ["timer", "run", "chat"] }), walks, asked };
}

test("no event, alarm or page walks through a whole table", () => {
  const { ledger, walks, asked } = watched();
  ledger.setMeta("pruned", new Date(NOW).toISOString().slice(0, 10)); // the daily clean-up may
  const pull = (number, verdict, more = {}) => ({ repo: "flisk-sh/gel", number, public: true, verdict, why: "a check is red", chat: "0123456789ab", sign: NOW, ...more });
  ledger.apply({ id: "t", type: "timer.fired", timer: "full merge run", repo: "flisk-sh/gel", workflow: "merge-green.yml", every: 15 * MIN, grace: 0, at: NOW, public: true }, NOW);
  for (const [n, status, conclusion] of [[1, "waiting"], [1, "running"], [2, "waiting"], [2, "completed", "cancelled"], [1, "completed", "success"], [3, "running"], [3, "completed", "cancelled"], [4, "waiting"]]) ledger.apply(run(n, status, NOW, { conclusion }), NOW);
  ledger.apply({ id: "p1", type: "pulls.seen", at: NOW, pulls: [pull(1, "wait"), pull(2, "block")] }, NOW);
  ledger.apply({ id: "c1", type: "pulls.closed", at: NOW, pulls: [{ repo: "flisk-sh/gel", number: 1, opened: NOW - DAY, closed: NOW, merged: true, public: true }] }, NOW);
  ledger.signal(NOW, { chat: "a", state: "stopped", cause: "rate_limit", at: NOW });
  ledger.signal(NOW + MIN, { chat: "b", state: "done", at: NOW + MIN });
  for (let t = NOW; t < NOW + 5 * 60 * MIN; t += 5 * MIN) {
    ledger.tick(t);
    for (const c of ledger.take(t)) ledger.report(t, { key: c.key, state: "failed" });
  }
  ledger.health(NOW); ledger.unread(NOW); page(ledger, NOW);
  assert.ok(asked.size > 25, `only ${asked.size} questions were asked`);
  assert.deepEqual([...walks], []);
});

test("the clean-up runs once a day and removes only what is old", () => {
  const { ledger, asked } = watched(), count = (t) => ledger.sql(`SELECT COUNT(*) AS n FROM ${t}`)[0].n;
  ledger.apply(run(1, "completed", NOW, { conclusion: "success" }), NOW);
  const later = NOW + KEEP - DAY;
  ledger.apply(run(2, "completed", later, { conclusion: "success" }), later);
  ledger.tick(later);
  assert.deepEqual([count("events"), count("records")], [2, 2]);
  asked.clear();
  ledger.tick(later + MIN);
  assert.ok(![...asked].some((q) => q.startsWith("DELETE")));
  ledger.tick(NOW + KEEP + DAY);
  assert.deepEqual([count("events"), count("records"), count("audit")], [1, 1, 1]);
  ledger.tick(later + KEEP + DAY);
  assert.deepEqual([count("events"), count("records"), count("audit")], [0, 0, 0]);
});

test("a run that ended long ago is no heir, and one that ended since is", () => {
  const { ledger } = watched(), done = (n, at) => ledger.apply(run(n, "completed", at, { conclusion: "success" }), at);
  done(1, NOW - DAY);
  ledger.apply(run(2, "completed", NOW, { conclusion: "cancelled" }), NOW);
  assert.equal(ledger.get("run:2.1").state, "lost");
  done(4, NOW + MIN);
  ledger.apply(run(3, "completed", NOW, { conclusion: "cancelled" }), NOW + 2 * MIN);
  assert.equal(ledger.get("run:3.1").state, "done");
});
