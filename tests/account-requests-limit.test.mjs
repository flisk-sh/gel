// The account's requests to Durable Objects ran out on 2027-01-01, and ten lines of the fixer's list were this one cause.
import { test } from "node:test";
import assert from "node:assert/strict";
import { plan, isAccountLimit } from "../lib/trace-watch.mjs";

const NOW = Date.parse("2027-01-01T12:00:00Z");
const ago = (h) => new Date(NOW - h * 3_600_000).toISOString();
const why = "Error: Exceeded allowed volume of requests in Durable Objects free tier.";

test("the account's requests to Durable Objects running out is one cause, not a bug of the app that met it", async () => {
  assert.ok(isAccountLimit({ why }));
  const group = { id: "d".repeat(16), app: "voto", repo: "flisk-sh/voto", route: "/scheduled", kind: "error", why, place: "",
    count: 3, first_seen: ago(3), last_seen: ago(1), state: "open", commits: [{ sha: null, count: 3, first: ago(3), last: ago(1) }] };
  const { out, log } = await plan({ groups: [group], now: NOW, io: { mergedSince: async () => false } });
  assert.deepEqual(Object.keys(out.repos), []);
  assert.ok(log.some((l) => l.startsWith("::notice::1 groups")));
});
