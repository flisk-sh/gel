// The page lists the drafts that nobody says anything about: no push, no comment and no "Waits for:" line for six hours.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Ledger } from "../ledger/engine.mjs";
import { nodeStore } from "../ledger/node-store.mjs";
import { DRAFT_QUIET, page } from "../ledger/page.mjs";

const NOW = Date.parse("2026-12-25T19:00:00Z"), H = 3_600_000;
const list = (l, at) => page(l, at).split("<h2>Drafts that say nothing</h2>")[1].split("<h2>")[0];

test("a draft is listed after six quiet hours, unless it says what it waits for", () => {
  const l = new Ledger(nodeStore()), draft = (number, over) => ({ repo: "flisk-sh/chat", number, verdict: "skip", why: "draft", public: true, ...over });
  const pulls = [draft(1), draft(2, { sign: NOW + 3 * H }), draft(3, { waits: { what: "the release of flisk-cli" } }), draft(4, { waits: { what: "the owner, to say yes" } }), draft(5, { why: "checks failed: a" })];
  l.apply({ id: "a", type: "pulls.seen", at: NOW, pulls }, NOW);
  assert.match(list(l, NOW + DRAFT_QUIET), /<p>None\.<\/p>/);
  l.apply({ id: "b", type: "pulls.seen", at: NOW + 4 * H, pulls }, NOW + 4 * H);
  const html = list(l, NOW + DRAFT_QUIET + 60_000);
  assert.deepEqual([...html.matchAll(/chat#(\d)/g)].map((m) => m[1]), ["1"]);
  assert.match(html, /6 h ago/);
});
