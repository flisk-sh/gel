// The account's free storage rows ran out on 2026-12-26: one cause, 16 of the 35 lines on the fixer's list (docs/adr/0080).
import { test } from "node:test";
import assert from "node:assert/strict";
import { plan } from "../lib/trace-watch.mjs";

const NOW = Date.parse("2026-12-27T12:00:00Z");
const ago = (h) => new Date(NOW - h * 3_600_000).toISOString();
const group = (over) => ({ id: "39a359ca375e9035", app: "chat", repo: "flisk-sh/chat", route: "/api/save", kind: "error", why: "Error: fetch failed", place: "",
  count: 3, first_seen: ago(3), last_seen: ago(1), state: "open", commits: [{ sha: null, count: 3, first: ago(3), last: ago(1) }], ...over });
const io = { mergedSince: async () => false };

test("the account's storage limit is one cause, not a bug of each app that met it", async () => {
  const words = "Error: Exceeded allowed rows read or written in Durable Objects free tier.";
  const limit = (id, app, over) => group({ id, app, repo: `flisk-sh/${app}`, why: words, ...over });
  const real = group();
  const groups = [limit("a".repeat(16), "tools"), limit("c".repeat(16), "voto", { last_seen: ago(0.5), why: `the clock failed: ${words}` }), real];
  // one was on the list of the run before, from before this rule
  const previous = { ["a".repeat(16)]: { repo: "flisk-sh/tools", since: ago(8), last: ago(1), status: "open" } };
  const { out, log } = await plan({ groups, previous, now: NOW, io });
  assert.deepEqual(Object.keys(out.repos), ["flisk-sh/chat"], "only the real one takes a turn of the fixer");
  assert.equal(log.filter((l) => /^::notice::2 groups in 2 apps are one cause.*last at 2026-12-27T11:30Z/.test(l)).length, 1, "it is said once");
  assert.ok(!(await plan({ groups: [real], now: NOW, io })).log.some((l) => l.startsWith("::notice::")));
});

test("the account's requests to Durable Objects running out is the same one cause (1 Jan 2027)", async () => {
  const groups = [group({ id: "d".repeat(16), app: "voto", repo: "flisk-sh/voto", why: "Error: Exceeded allowed volume of requests in Durable Objects free tier." })];
  const { out, log } = await plan({ groups, now: NOW, io });
  assert.deepEqual(Object.keys(out.repos), []);
  assert.ok(log.some((l) => l.startsWith("::notice::1 groups")));
});
