import { test } from "node:test";
import assert from "node:assert/strict";
import { probe, parseBody, wafOf, toolFacts, keyFor } from "../lib/mcp-probe.mjs";

const TOOL = { name: "check_packages", title: "Check packages", description: "Use before installing dependencies: says whether each name exists.", inputSchema: { type: "object" }, annotations: { readOnlyHint: true } };
// A fake MCP server: `opts` turns its faults on.
function server(opts = {}) {
  const calls = [];
  const fetchFn = async (url, init) => {
    calls.push({ method: init.method, headers: init.headers, body: init.body && JSON.parse(init.body) });
    const json = (body, status = 200, headers = {}) => new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });
    if (opts.waf) return new Response("<title>Attention Required! | Cloudflare</title>", { status: 403, headers: { server: "cloudflare" } });
    if (init.method === "GET") return json(undefined, opts.getStatus ?? 405);
    const m = JSON.parse(init.body);
    const ok = (result) => json({ jsonrpc: "2.0", id: m.id, result });
    if (m.id === undefined) return json(undefined, 202);
    const caps = { tools: {}, ...(opts.prompts ? { prompts: {} } : {}) };
    switch (m.method) {
      case "server/discover": return opts.legacyOnly ? json({ jsonrpc: "2.0", id: m.id, error: { code: -32601, message: "Method not found" } }, 400) : ok({ supportedVersions: ["2026-07-28", "2025-06-18"], capabilities: caps });
      case "initialize": return ok({ protocolVersion: "2025-06-18", capabilities: caps, serverInfo: { name: "x", version: "1" } });
      case "tools/list": return ok({ tools: [TOOL] });
      case "prompts/list": return opts.promptsBroken ? json({ jsonrpc: "2.0", id: m.id, error: { code: -32601, message: "Method not found" } }) : ok({ prompts: [] });
      default: return json({ jsonrpc: "2.0", id: m.id, error: { code: -32601, message: "Method not found" } });
    }
  };
  return { fetchFn, calls };
}

test("a healthy server passes every step, in both protocol eras", async () => {
  const { fetchFn, calls } = server();
  const r = await probe({ url: "https://x.example/mcp", fetchFn, now: () => new Date("2026-12-18T00:00:00Z") });
  assert.equal(r.ok, true);
  assert.deepEqual(r.protocol, { modern: true, legacy: true, negotiated: "2025-06-18" });
  assert.deepEqual(r.steps.map((s) => s.step), ["discover", "initialize", "initialized", "tools/list", "tools/list (2026-07-28)", "GET"]);
  assert.equal(r.tools[0].descriptionLength, TOOL.description.length);
  assert.equal(r.measuredAt, "2026-12-18T00:00:00.000Z");
  // the 2026-07-28 requests repeat the version and method in headers and _meta, as the spec asks
  const d = calls[0];
  assert.equal(d.headers["mcp-protocol-version"], "2026-07-28");
  assert.equal(d.headers["mcp-method"], "server/discover");
  assert.equal(d.body.params._meta["io.modelcontextprotocol/protocolVersion"], "2026-07-28");
  assert.ok(!calls.some((c) => c.body?.method === "tools/call"), "a probe never calls a tool");
});

test("a legacy-only server that refuses discover cleanly still passes", async () => {
  const r = await probe({ url: "https://x.example/mcp", fetchFn: server({ legacyOnly: true }).fetchFn });
  assert.equal(r.ok, true);
  assert.equal(r.protocol.modern, false);
  assert.equal(r.steps.find((s) => s.step === "discover").required, false);
});

test("an advertised list that errors fails the probe", async () => {
  const r = await probe({ url: "https://x.example/mcp", fetchFn: server({ prompts: true, promptsBroken: true }).fetchFn });
  assert.equal(r.ok, false);
  assert.match(r.steps.find((s) => s.step === "prompts/list").error, /Method not found/);
});

test("a WAF challenge and a GET that is not 405 are reported", async () => {
  const w = await probe({ url: "https://x.example/mcp", fetchFn: server({ waf: true }).fetchFn });
  assert.equal(w.ok, false);
  assert.equal(w.steps.find((s) => s.step === "initialize").waf, "Cloudflare");
  const g = await probe({ url: "https://x.example/mcp", fetchFn: server({ getStatus: 403 }).fetchFn });
  assert.equal(g.ok, false);
  assert.equal(g.steps.find((s) => s.step === "GET").ok, false);
});

test("only https URLs are probed", async () => {
  await assert.rejects(probe({ url: "http://x.example/mcp", fetchFn: server().fetchFn }), /https/);
});

test("helpers read event streams, tell a WAF from the server, and summarise tools", () => {
  assert.deepEqual(parseBody('event: message\ndata: {"jsonrpc":"2.0","id":1,"result":{}}\n\n', "text/event-stream"), { jsonrpc: "2.0", id: 1, result: {} });
  assert.equal(wafOf(403, "cloudflare", "Ray ID: 123"), "Cloudflare");
  assert.equal(wafOf(403, "cloudflare", '{"error":"forbidden"}'), undefined);
  assert.deepEqual(toolFacts([{ name: "a", description: " short ", annotations: { title: "A" } }]), [{ name: "a", title: "A", descriptionLength: 5, annotations: true, readOnlyHint: null }]);
});

test("a server behind a key gets the key from GEL_MCP_KEYS, and the result never holds it", async () => {
  const url = "https://x.example/mcp";
  const env = { GEL_MCP_KEYS: JSON.stringify({ [url]: "gelp_0123456789abcdef0123456789abcdef" }) };
  assert.equal(keyFor(url, env), "gelp_0123456789abcdef0123456789abcdef");
  assert.equal(keyFor("https://other/mcp", env), "");
  assert.equal(keyFor(url, { GEL_MCP_KEYS: "not json" }), "");
  const { fetchFn, calls } = server();
  const gate = async (u, init) => init.headers.authorization === "Bearer gelp_0123456789abcdef0123456789abcdef" ? fetchFn(u, init) : new Response('{"error":"send Authorization"}', { status: 401 });
  const r = await probe({ url, fetchFn: gate, key: keyFor(url, env) });
  assert.equal(r.ok, true);
  assert.equal(r.auth, "key");
  assert.ok(calls.length > 0);
  assert.doesNotMatch(JSON.stringify(r), /gelp_/);
  const no = await probe({ url, fetchFn: gate, key: "" });
  assert.equal(no.ok, false);
  assert.equal(no.auth, "none");
});
