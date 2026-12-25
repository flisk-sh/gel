// The ledger's storage on Node's own SQLite, for the tests and for a run on a laptop. In production it is a Durable Object.
import { DatabaseSync } from "node:sqlite";

export function nodeStore(file = ":memory:") {
  const db = new DatabaseSync(file);
  let depth = 0;
  return {
    sql: (query, ...values) => db.prepare(query).all(...values),
    tx(fn) {
      if (depth) return fn();
      db.exec("BEGIN IMMEDIATE");
      depth++;
      try { const out = fn(); db.exec("COMMIT"); return out; } catch (e) { db.exec("ROLLBACK"); throw e; } finally { depth--; }
    },
  };
}
