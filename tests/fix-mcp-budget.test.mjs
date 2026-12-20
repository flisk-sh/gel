// flisk-cli's 22 tools, each retried against a rate limited model, ran the MCP job past its 30 minutes (2026-12-20).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fixMcp } from "../lib/fix-mcp.mjs";

test("fixMcp stops asking a model that is rate limited or out of time, and reports the other tools", async () => {
  const tool = (n) => `  { name: "${n}", inputSchema: {} },\n`;
  const root = mkdtempSync(join(tmpdir(), "gel-mcp-down-"));
  writeFileSync(join(root, "mcp.js"), `export const TOOLS = [\n${tool("a")}${tool("b")}${tool("c")}];\n`);
  let asked = 0;
  const busy = async () => { asked++; throw new Error("inference returned HTTP 429"); };
  const res = await fixMcp(root, { files: ["mcp.js"], describe: busy });
  assert.equal(asked, 1);
  assert.equal(res.unresolved.length, 3);
  assert.ok(res.unresolved.every((u) => /HTTP 429/.test(u.why)));

  let t = 0;
  asked = 0;
  const slow = async () => { asked++; t += 11 * 60_000; return "{}"; };
  const late = await fixMcp(root, { files: ["mcp.js"], describe: slow, now: () => new Date(t) });
  assert.equal(asked, 1);
  assert.match(late.unresolved.at(-1).why, /timed out/);
});
