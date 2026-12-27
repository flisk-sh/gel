// The endowment guard over the recorded visit (house/flisk/endowment/cases.json holds the verdicts; these are the messages).
import { test } from "node:test";
import assert from "node:assert/strict";
import { judge, limits, run } from "../house/flisk/endowment/index.mjs";

const cfg = { endowment: { url: "https://example.com/" } };
const ctx = { now: "2026-12-21T12:00:00Z" };
const check = (entry) => run({ cfg, ctx, files: ["docs/endowment.json"], read: () => JSON.stringify({ measuredAt: "2026-12-21T00:00:00Z", entries: [entry] }) });

test("limits: the defaults, and what a config changes", () => {
  assert.deepEqual(limits(cfg), { resultFile: "docs/endowment.json", maxDays: 30 });
  assert.deepEqual(limits({ endowment: { result: " docs/own.json ", max_age_days: 7 } }), { resultFile: "docs/own.json", maxDays: 7 });
  assert.deepEqual(limits({ endowment: { max_age_days: 0, result: "  " } }), limits(cfg));
});

test("each way to fail says what to change", () => {
  assert.equal(judge({ page: "https://example.com/", box: true, kept: "saved in the browser" }), null);
  assert.match(judge({ page: "https://example.com/", box: false, kept: null }), /no box to type into/);
  assert.match(judge({ page: "https://example.com/", box: true, kept: null }), /gone when they come back/);
  assert.match(judge({ event: "owned", visitors: 3, endowed: 1 }), /run `gel endowment` again/);
  assert.equal(judge({ unit: "pages", made: 92, kept: 0 }), null);
  assert.match(judge({ unit: "MCP calls", made: 0 }), /no visitor has made any MCP calls yet/);
  assert.match(judge({ unit: "pages", made: 1, kept: 2 }), /at most that/);
});

test("a count alone needs no page, and what the config asks for must be in the result", () => {
  const counted = (endowment, entries) => run({ cfg: { endowment }, ctx, files: ["docs/endowment.json"], read: () => JSON.stringify({ measuredAt: ctx.now, entries }) }).findings.map((f) => f.message);
  const pages = { unit: "pages", count: "node scripts/x.mjs" };
  assert.deepEqual(counted(pages, [{ unit: "pages", made: 92 }]), []);
  assert.match(counted({ ...pages, url: "https://example.com/" }, [{ unit: "pages", made: 92 }])[0], /was not visited/);
  assert.match(counted(pages, [{ page: "x", box: true, kept: "shown on the page" }])[0], /pages were not counted/);
  assert.match(counted({ count: "node x.mjs" }, [])[0], /needs an "endowment.unit"/);
});

test("a page name from the file cannot start a workflow command", () => {
  const { findings } = check({ page: "x\n::error::hi", box: false });
  assert.equal(findings.length, 1);
  assert.ok(!findings[0].message.includes("\n"));
});
