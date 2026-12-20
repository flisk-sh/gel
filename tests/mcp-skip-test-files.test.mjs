import { test } from "node:test";
import assert from "node:assert/strict";
import { run } from "../guards/mcp-server/index.mjs";

const fake = 'export const T = [{ name: "lookup", inputSchema: {} }];\nif (url.pathname === "/mcp") handle();\n';

test("fake MCP servers in test-support, fixtures and .test.mjs files are not judged", () => {
  const files = ["cli/src/test-support/fake-mcp-server.ts", "x/fixtures/server.js", "scripts/mcp-parity.test.mjs"];
  const res = run({ cfg: {}, files, read: () => fake, ctx: {} });
  assert.deepEqual(res.findings, []);
});

test("a real server file is still judged", () => {
  const res = run({ cfg: {}, files: ["src/app.ts"], read: () => fake, ctx: {} });
  assert.ok(res.findings.some((f) => /no title/.test(f.message)));
});
