import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { run } from "../guards/mcp-versions/index.mjs";
import { WHOLE_TREE } from "../lib/guards.mjs";
import { probe } from "../lib/mcp-probe.mjs";

const answer = (body) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
const server = (version) => async (_url, { body }) => {
  const { id, method, params } = body ? JSON.parse(body) : {};
  if (method === "initialize") return answer({ jsonrpc: "2.0", id, result: { protocolVersion: version(params.protocolVersion), capabilities: {}, serverInfo: { name: "x", version: "1" } } });
  return answer({ jsonrpc: "2.0", id, result: { tools: [] } });
};

test("mcp-probe records whether a server says an unsupported version back, without a new step", async () => {
  const echo = await probe({ url: "https://a.example.org/mcp", fetchFn: server((v) => v) });
  const fixed = await probe({ url: "https://a.example.org/mcp", fetchFn: server(() => "2025-06-18") });
  assert.equal(echo.protocol.repeats, true);
  assert.equal("repeats" in fixed.protocol, false);
  assert.equal(fixed.steps.filter((s) => s.method === "initialize").length, 1);
});

test("the Flisk house lists the versions, and the check reads the whole tree", () => {
  const cfg = JSON.parse(readFileSync(new URL("../house/flisk/house.json", import.meta.url), "utf8")).settings;
  const text = 'if (method === "initialize") return ok({ protocolVersion: "2025-03-26" });\n';
  const res = run({ cfg, files: ["src/mcp.js"], read: () => text });
  assert.match(res.findings[0].message, /the list is 2026-07-28, 2025-06-18, 2025-03-26, 2024-11-05/);
  assert.equal(WHOLE_TREE.has("mcp-versions"), true);
});
