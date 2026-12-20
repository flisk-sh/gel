import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { effectiveLevel, promotedConfig, cleanWeek, probeNeedsRefresh } from "../lib/mcp-promote.mjs";
import { loadConfig } from "../lib/config.mjs";

const NOW = Date.parse("2026-12-30T00:00:00Z");
const rec = (daysAgo, findings) => ({ ts: new Date(NOW - daysAgo * 86_400_000).toISOString(), results: findings === undefined ? [] : [{ guard: "mcp-server", findings }] });
const resolved = (cfg) => {
  const root = mkdtempSync(join(tmpdir(), "gel-p-"));
  mkdirSync(join(root, "docs"));
  writeFileSync(join(root, "docs", "gel.json"), JSON.stringify(cfg));
  return loadConfig(root, {});
};

test("clean only after seven unbroken days without a finding", () => {
  assert.equal(cleanWeek([rec(9, 0), rec(3, 0), rec(0, 0)], { now: NOW }).clean, true);
  assert.equal(cleanWeek([rec(3, 0), rec(0, 0)], { now: NOW }).clean, false, "too young");
  assert.equal(cleanWeek([rec(20, 0), rec(2, 1), rec(1, 0)], { now: NOW }).clean, false, "a finding restarts the week");
  assert.equal(cleanWeek([rec(20, 1), rec(8, 0)], { now: NOW }).clean, true);
  assert.equal(cleanWeek([rec(30), rec(0, 2)], { now: NOW }).clean, false);
  assert.equal(cleanWeek([], { now: NOW }).clean, false, "no run proves nothing");
});

test("in a report repo only mcp-server starts to block; nothing else changes", () => {
  const before = { mode: "report", mcp_server: { url: "https://x.flisk.si/mcp" } };
  const after = promotedConfig(before);
  assert.deepEqual(after.enforce, ["mcp-server"]);
  const a = resolved(before).guards, b = resolved(after).guards;
  assert.equal(b["mcp-server"], "block");
  assert.deepEqual({ ...b, "mcp-server": "report" }, a);
  assert.equal(effectiveLevel(before), "report");
  assert.equal(effectiveLevel(after), "block");
});

test("in a block repo the listed level is raised, with no enforce", () => {
  const before = { mode: "block", guards: { "mcp-server": "report" } };
  const after = promotedConfig(before);
  assert.equal(after.enforce, undefined);
  assert.equal(resolved(after).guards["mcp-server"], "block");
  assert.equal(effectiveLevel(before), "report");
  assert.equal(effectiveLevel({ mode: "block" }), "block");
});

test("off stays off, and enforce cannot turn an off guard on", () => {
  assert.equal(effectiveLevel({ guards: { "mcp-server": "off" }, enforce: ["mcp-server"] }), "off");
  assert.equal(resolved({ mode: "report", guards: { "mcp-server": "off" }, enforce: ["mcp-server"] }).guards["mcp-server"], "off");
});

test("the probe is refreshed two days before the guard would call it stale", () => {
  const cfg = { mcp_server: { url: "https://x/mcp", max_age_days: 7 } };
  const probe = (daysAgo, url = "https://x/mcp") => JSON.stringify({ url, measuredAt: new Date(NOW - daysAgo * 86_400_000).toISOString() });
  assert.equal(probeNeedsRefresh(probe(4), cfg, NOW), false);
  assert.equal(probeNeedsRefresh(probe(6), cfg, NOW), true);
  assert.equal(probeNeedsRefresh(probe(1, "https://y/mcp"), cfg, NOW), true);
  assert.equal(probeNeedsRefresh(null, cfg, NOW), true);
  assert.equal(probeNeedsRefresh("not json", cfg, NOW), true);
});
