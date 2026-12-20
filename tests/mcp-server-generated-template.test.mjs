import { test } from "node:test";
import assert from "node:assert/strict";
import { run } from "../guards/mcp-server/index.mjs";

const check = (files) => run({ cfg: {}, files: Object.keys(files), read: (f) => files[f] ?? null });

// flisk-sh/flisk-cli writes a whole MCP server for a new app as one template string (flisk-sh/gel#336)
const GENERATOR = "export function getMcpIndexTemplate(name) {\n  return `import { createServer } from 'node:http';\nconst server = createServer((req, res) => {\n  const path = new URL(req.url, 'http://x').pathname;\n  if (path === '/mcp') res.end('ok');\n});\n`;\n}\n";
const SERVER = "export default { fetch(req) { const url = new URL(req.url); if (url.pathname === '/mcp') return new Response('ok'); } };\n";

test("an MCP server a generator writes into a template string is not this repo's server", async () => {
  const r = await check({ "cli/src/backend-frameworks/mcp.ts": GENERATOR, "package.json": "{}" });
  assert.deepEqual(r.findings.map((f) => f.message).filter((m) => /serves MCP/.test(m)), []);
});

test("a repo that routes /mcp itself still has to declare its server", async () => {
  const r = await check({ "src/index.ts": SERVER, "package.json": "{}" });
  assert.ok(r.findings.some((f) => /serves MCP but docs\/gel\.json has no "mcp_server"/.test(f.message)));
});
