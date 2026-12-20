import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fixMcp } from "../lib/fix-mcp.mjs";

// flisk-sh/flisk-cli (flisk-sh/gel#336): a scaffold generator that writes an MCP server into a template string, and the
// real server, a Worker with two custom domains
const repo = () => {
  const root = mkdtempSync(join(tmpdir(), "gel-mcp-many-"));
  const all = {
    "docs/gel.json": JSON.stringify({ mode: "block" }),
    "cli/src/backend-frameworks/mcp.ts": "export const tpl = () => `const path = new URL(req.url).pathname;\nif (path === '/mcp') serve();\n`;\n",
    "workers/app-builder-mcp/wrangler.toml": 'routes = [\n  { pattern = "build.example", custom_domain = true },\n  { pattern = "mcp.example", custom_domain = true },\n]\n',
    "workers/app-builder-mcp/src/index.js": 'if (url.pathname === "/mcp") handle();\n',
  };
  for (const [f, text] of Object.entries(all)) { mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), text); }
  return { root, files: Object.keys(all) };
};
const never = async () => { throw new Error("no model call"); };

test("the real Worker is declared at the first of its domains whose probe passes, not the generator", async () => {
  const { root, files } = repo();
  const probed = [];
  const probeFn = async ({ url }) => { probed.push(url); return { measuredAt: new Date().toISOString(), url, ok: url === "https://mcp.example/mcp", steps: [] }; };
  const res = await fixMcp(root, { cfg: {}, files, probeFn, describe: never });
  assert.deepEqual(res.unresolved, []);
  assert.deepEqual(probed.slice(0, 2), ["https://build.example/mcp", "https://mcp.example/mcp"]);
  assert.equal(JSON.parse(readFileSync(join(root, "docs/gel.json"), "utf8")).mcp_server.url, "https://mcp.example/mcp");
});

test("when no domain's probe passes, nothing is declared and every failed URL is named", async () => {
  const { root, files } = repo();
  const res = await fixMcp(root, { cfg: {}, files, probeFn: async ({ url }) => ({ url, ok: false, steps: [] }), describe: never });
  assert.match(res.unresolved[0].why, /live probe fails at https:\/\/build\.example\/mcp, https:\/\/mcp\.example\/mcp/);
  assert.equal(JSON.parse(readFileSync(join(root, "docs/gel.json"), "utf8")).mcp_server, undefined);
});
