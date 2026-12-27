import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fixMcp, customDomains, titleFromName, addDiscover } from "../lib/fix-mcp.mjs";

const server = (extra = {}) => {
  const root = mkdtempSync(join(tmpdir(), "gel-mcp-declare-"));
  const all = {
    "docs/gel.json": JSON.stringify({ mode: "block" }),
    "wrangler.toml": 'routes = [{ pattern = "x.example", custom_domain = true }]\n',
    "src/index.js": 'if (url.pathname === "/mcp") handle();\nexport const TOOLS = [\n  {\n    name: "pod_run",\n    description: "Run a command inside one pod.",\n    annotations: { readOnlyHint: false },\n    inputSchema: {},\n  },\n];\n',
    ...extra,
  };
  for (const [f, text] of Object.entries(all)) { mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), text); }
  return { root, files: Object.keys(all) };
};
const good = async ({ url }) => ({ measuredAt: new Date().toISOString(), url, ok: true, steps: [] });
const never = async () => { throw new Error("no model call for a title"); };

test("fixMcp declares a server from its custom domain and titles a tool without a model", async () => {
  const { root, files } = server();
  const res = await fixMcp(root, { cfg: {}, files, probeFn: good, describe: never });
  assert.deepEqual(res.unresolved, []);
  assert.equal(JSON.parse(readFileSync(join(root, "docs/gel.json"), "utf8")).mcp_server.url, "https://x.example/mcp");
  assert.match(readFileSync(join(root, "src/index.js"), "utf8"), /title: "Pod run",/);
});

test("fixMcp does not declare a server whose probe fails, and leaves a repo with the guard off", async () => {
  const a = server();
  const res = await fixMcp(a.root, { cfg: {}, files: a.files, probeFn: async ({ url }) => ({ url, ok: false, steps: [] }), describe: never });
  assert.match(res.unresolved[0].why, /live probe fails/);
  assert.equal(JSON.parse(readFileSync(join(a.root, "docs/gel.json"), "utf8")).mcp_server, undefined);
  const off = await fixMcp(a.root, { cfg: { guards: { "mcp-server": "off" } }, files: a.files, probeFn: never, describe: never });
  assert.deepEqual(off, { files: [], fixed: 0, unresolved: [] });
});

test("customDomains takes the nearest wrangler config and titleFromName reads camel and snake case", () => {
  const w = [{ file: "wrangler.toml", text: 'routes = [{ pattern = "root.example", custom_domain = true }]' }, { file: "a/wrangler.jsonc", text: '{"routes":[{"pattern":"a.example","custom_domain":true}]}' }];
  assert.deepEqual(customDomains("a/src/x.js", w), ["a.example"]);
  assert.deepEqual(customDomains("src/x.js", w), ["root.example"]);
  assert.equal(titleFromName("listPods_now"), "List pods now");
});

test("addDiscover copies the initialize reply for both routing styles", () => {
  const one = addDiscover(`  if (msg.method === 'initialize') return reply({ protocolVersion: '2025-06-18', capabilities: { tools: {} }, instructions: 'Read; then (write).' });\n`);
  assert.match(one, /if \(msg\.method === "server\/discover"\) return reply\(\{ resultType: "complete", supportedVersions: \["2026-07-28".*instructions: 'Read; then \(write\)\.' \}\);/);
  const list = `const V = ["2025-06-18", "2024-11-05"];\n`;
  const block = `    case "initialize": {\n      const asked = String(params.protocolVersion ?? "");\n      return ok({\n        protocolVersion: V.includes(asked)\n          ? asked\n          : V[0],\n        capabilities: {},\n      });\n    }\n`;
  assert.equal(addDiscover(block), block); // no list to read
  const out = addDiscover(list + block).slice(list.length);
  assert.match(out, /supportedVersions: \["2026-07-28", "2025-06-18", "2024-11-05"\]/);
  assert.match(out, /^    case "server\/discover":\n      return ok\(\{/);
  assert.doesNotMatch(out.slice(0, out.indexOf('case "initialize"')), /asked/);
  new Function("params", "V", "ok", "method", `switch (method) {\n${out}}`);
});

test("addDiscover offers only the versions that initialize answers", () => {
  const offered = (src) => /supportedVersions: (\[[^\]]*\])/.exec(addDiscover(src))?.[1];
  const reply = (value) => `  if (method === "initialize") return ok({ protocolVersion: ${value}, capabilities: { tools: {} } });\n`;
  // flisk-sh/pages#366: GEL offered 2025-06-18 there, and initialize answered it with 2025-03-26
  assert.equal(offered(`const PROTOCOL = "2025-03-26";\n${reply("PROTOCOL")}`), '["2026-07-28", "2025-03-26"]');
  assert.equal(offered(reply("'2025-06-18'")), '["2026-07-28", "2025-06-18"]');
  assert.equal(offered(reply("params?.protocolVersion || '2025-03-26'")), '["2026-07-28", "2025-06-18", "2025-03-26"]');
  const unknown = reply("negotiate(params)");
  assert.equal(addDiscover(unknown), unknown);
  const elsewhere = reply("VERSION");
  assert.equal(addDiscover(elsewhere), elsewhere);
});

test("addDiscover leaves a reply that needs a local of the initialize branch", () => {
  const src = `  if (method === "initialize") {\n    const info = build();\n    return reply({ protocolVersion: "x", serverInfo: info });\n  }\n`;
  assert.equal(addDiscover(src), src);
});

test("a commented-out route is no domain, and a config full of blank lines reads in linear time", () => {
  const text = '# routes = [{ pattern = "old.example", custom_domain = true }]\n  // { pattern = "js.example", custom_domain = true }\n' + "\n".repeat(50000) + 'routes = [{ pattern = "live.example", custom_domain = true }]\n';
  const t = Date.now();
  assert.deepEqual(customDomains("src/index.ts", [{ file: "wrangler.toml", text }]), ["live.example"]);
  assert.ok(Date.now() - t < 500, "blank lines must not make the comment strip backtrack");
});
