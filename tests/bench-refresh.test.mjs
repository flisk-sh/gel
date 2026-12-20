import { test } from "node:test";
import assert from "node:assert/strict";
import { workerName, benchTargets, usageFor, asFile } from "../lib/bench-refresh.mjs";

test("workerName reads toml and json wrangler configs", () => {
  assert.equal(workerName('name = "analytics"\nmain = "src/index.js"'), "analytics");
  assert.equal(workerName('{\n  // comment\n  "name": "mail-score",\n  "main": "src/index.js"\n}'), "mail-score");
  assert.equal(workerName(""), "");
});

test("benchTargets keeps repos that name an MCP URL, with their files and Worker", () => {
  const got = benchTargets([
    { repo: "flisk-sh/analytics", gelJson: JSON.stringify({ mcp_server: { url: "https://analytics.flisk.si/mcp" } }), wrangler: 'name = "analytics"' },
    { repo: "flisk-sh/custom", gelJson: JSON.stringify({ mcp_server: { url: "https://c.flisk.si/mcp", result: "docs/bench/probe.json" }, worker_budget: { result: "docs/bench/usage.json" } }), wrangler: null },
    { repo: "flisk-sh/no-mcp", gelJson: JSON.stringify({ mode: "block" }), wrangler: 'name = "x"' },
    { repo: "flisk-sh/old", gelJson: JSON.stringify({ status: "archived", mcp_server: { url: "https://o.flisk.si/mcp" } }), wrangler: null },
    { repo: "flisk-sh/plain-http", gelJson: JSON.stringify({ mcp_server: { url: "http://p.flisk.si/mcp" } }), wrangler: null },
    { repo: "flisk-sh/broken", gelJson: "{not json", wrangler: null },
    { repo: "flisk-sh/none", gelJson: null, wrangler: null },
  ]);
  assert.deepEqual(got, [
    { repo: "flisk-sh/analytics", url: "https://analytics.flisk.si/mcp", probeFile: "docs/bench/mcp-probe.json", usageFile: "docs/bench/worker-usage.json", script: "analytics" },
    { repo: "flisk-sh/custom", url: "https://c.flisk.si/mcp", probeFile: "docs/bench/probe.json", usageFile: "docs/bench/usage.json", script: "" },
  ]);
});

test("usageFor keeps only the repo's own Worker, and writes 0 for a quiet one", () => {
  const m = { measuredAt: "2026-12-19T06:00:00.000Z", day: "2026-12-18", dailyLimit: 100000, scripts: [{ script: "chat", requests: 900, errors: 1 }, { script: "analytics", requests: 40, errors: 0 }] };
  assert.deepEqual(usageFor(m, "analytics").scripts, [{ script: "analytics", requests: 40, errors: 0 }]);
  assert.equal(usageFor(m, "analytics").measuredAt, m.measuredAt);
  assert.deepEqual(usageFor(m, "quiet").scripts, [{ script: "quiet", requests: 0, errors: 0 }]);
  assert.equal(m.scripts.length, 2);
});

test("asFile writes pretty JSON with a final newline", () => {
  assert.equal(asFile({ a: 1 }), '{\n  "a": 1\n}\n');
});
