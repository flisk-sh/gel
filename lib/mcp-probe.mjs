// `gel mcp-probe`: connect to a live MCP server the way directory scanners do (Tedix, the Claude directory, the MCP SDK
// client in "auto" mode) and record every step, so the mcp-server guard has a measurement to judge. Plain fetch, no SDK and
// no dependency. It never calls tools/call: a probe costs about eight requests and no tool run.
// See docs/mcp-connectors.md for why each step is here.
export const MODERN = "2026-07-28";
export const LEGACY = "2025-06-18";
const NOBODY = "1900-01-01";
const META_VERSION = "io.modelcontextprotocol/protocolVersion";
const META_CLIENT = "io.modelcontextprotocol/clientInfo";
export const USER_AGENT = "gel-mcp-probe/1.0 (+https://github.com/flisk-sh/gel)";
const CLIENT = { name: "gel-mcp-probe", version: "1.0.0" };
// The lists a server may advertise in `capabilities`, and the method a scanner calls for each.
export const LISTS = { resources: ["resources/list", "resources/templates/list"], prompts: ["prompts/list"] };

/** The JSON-RPC message in a response body: plain JSON, or the last `data:` event of an event stream. */
export function parseBody(text, type = "") {
  if (/text\/event-stream/i.test(type) || /^(event|data):/m.test(text)) {
    const data = text.split(/\r?\n/).filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim()).filter(Boolean);
    for (let i = data.length - 1; i >= 0; i--) { try { return JSON.parse(data[i]); } catch {} }
    return undefined;
  }
  try { return JSON.parse(text); } catch { return undefined; }
}

/** A 403 from a CDN or WAF rather than from the server, the way Tedix tells them apart. */
export function wafOf(status, server = "", body = "") {
  if (status !== 403) return undefined;
  const s = server.toLowerCase();
  if (s.includes("cloudfront")) return "CloudFront";
  if (s.includes("cloudflare") && /attention required|cf-chl|challenge|ray id/i.test(body)) return "Cloudflare";
  if (s.includes("akamai") || body.includes("Akamai")) return "Akamai";
  return undefined;
}

/** Pure: what each tool's listing looks like to a directory (description length, title, annotations). */
export function toolFacts(tools) {
  return (Array.isArray(tools) ? tools : []).map((t) => ({
    name: String(t?.name ?? ""),
    title: typeof t?.title === "string" ? t.title : typeof t?.annotations?.title === "string" ? t.annotations.title : null,
    descriptionLength: typeof t?.description === "string" ? t.description.trim().length : 0,
    annotations: t?.annotations != null && typeof t.annotations === "object",
    readOnlyHint: t?.annotations?.readOnlyHint ?? null,
  }));
}

/**
 * The key GEL sends to a server whose /mcp needs one, from GEL_MCP_KEYS: a JSON map of URL to key that flisk-sh/secrets
 * writes (mcpProbeKeys in its targets.json). Such a key answers the handshake and tools/list only. Empty when none.
 */
export function keyFor(url, env = process.env) {
  try { const k = JSON.parse(env.GEL_MCP_KEYS || "{}")[url]; return typeof k === "string" ? k : ""; } catch { return ""; }
}

export async function probe({ url, fetchFn = fetch, userAgent = USER_AGENT, timeoutMs = 15000, now = () => new Date(), key = keyFor(url) }) {
  if (!/^https:\/\//.test(url ?? "")) throw new Error("--url must be an https URL ending in the MCP path, for example https://host/mcp");
  const steps = [];
  let id = 0;
  const call = async (step, { method, params, version, notification = false, httpMethod = "POST", required = true, listed = true }) => {
    const headers = { "user-agent": userAgent, accept: "application/json, text/event-stream" };
    // the key goes only in this header: it is never written to the result or a log
    if (key) headers.authorization = `Bearer ${key}`;
    let body;
    if (httpMethod === "POST") {
      headers["content-type"] = "application/json";
      if (version === MODERN) { headers["mcp-protocol-version"] = MODERN; headers["mcp-method"] = method; }
      else if (version) headers["mcp-protocol-version"] = version;
      const p = version === MODERN ? { ...(params ?? {}), _meta: { [META_VERSION]: MODERN, [META_CLIENT]: CLIENT } } : params;
      body = JSON.stringify({ jsonrpc: "2.0", ...(notification ? {} : { id: ++id }), method, ...(p ? { params: p } : {}) });
    }
    const t0 = Date.now();
    const row = { step, method: httpMethod === "POST" ? method : httpMethod, required, ok: false, status: 0, ms: 0 };
    try {
      const res = await fetchFn(url, { method: httpMethod, headers, body, signal: AbortSignal.timeout(timeoutMs) });
      row.status = res.status; row.ms = Date.now() - t0;
      const text = await res.text().catch(() => "");
      const waf = wafOf(res.status, res.headers.get("server") ?? "", text);
      if (waf) row.waf = waf;
      row.message = parseBody(text, res.headers.get("content-type") ?? "");
      if (row.message?.error) row.error = `${row.message.error.code}: ${row.message.error.message}`;
    } catch (e) {
      row.ms = Date.now() - t0;
      row.error = e?.name === "TimeoutError" || e?.name === "AbortError" ? `timeout after ${timeoutMs} ms` : String(e?.message ?? e);
    }
    if (listed) steps.push(row);
    return row;
  };
  const done = (row, ok, why) => { row.ok = Boolean(ok); if (!row.ok && why && !row.error) row.error = why; delete row.message; return row; };

  // 1. The 2026-07-28 stateless revision. Optional: a server that refuses it cleanly lets the client fall back to initialize.
  const discover = await call("discover", { method: "server/discover", version: MODERN, required: false });
  const modern = discover.status === 200 && Array.isArray(discover.message?.result?.supportedVersions) && discover.message.result.supportedVersions.includes(MODERN);
  const discoverCaps = discover.message?.result?.capabilities;
  const discoverInfo = discover.message?.result?._meta?.["io.modelcontextprotocol/serverInfo"];
  // A 5xx or a timeout here is what breaks scanners that try discover first: they never get to initialize.
  done(discover, modern || (discover.status >= 400 && discover.status < 500) || (discover.status === 200 && discover.message?.error), discover.status >= 500 || !discover.status ? "server/discover failed instead of refusing cleanly" : "server/discover does not offer 2026-07-28");
  if (!modern && discover.status >= 400 && discover.status < 500) discover.required = false;

  // 2. The legacy handshake, which every older client and many catalogues still use.
  const init = await call("initialize", { method: "initialize", params: { protocolVersion: LEGACY, capabilities: {}, clientInfo: CLIENT } });
  const initResult = init.message?.result;
  done(init, init.status === 200 && initResult && typeof initResult.protocolVersion === "string", "initialize returned no result");
  const capabilities = initResult?.capabilities ?? discoverCaps ?? {};
  const version = initResult?.protocolVersion ?? LEGACY;
  // A version nobody speaks: a server must answer with one it does, not say this one back (ADR 0085). Not a step: it fails nothing.
  const odd = init.ok ? await call("initialize (unsupported version)", { method: "initialize", params: { protocolVersion: NOBODY, capabilities: {}, clientInfo: CLIENT }, required: false, listed: false }) : null;
  const repeats = odd?.message?.result ? odd.message.result.protocolVersion === NOBODY : undefined;
  const initialized = await call("initialized", { method: "notifications/initialized", version, notification: true });
  done(initialized, [200, 202, 204].includes(initialized.status), `the initialized notice got HTTP ${initialized.status}`);

  // 3. tools/list in each era the server speaks.
  const tools = await call("tools/list", { method: "tools/list", version });
  const toolList = tools.message?.result?.tools;
  done(tools, tools.status === 200 && Array.isArray(toolList), "tools/list returned no tools array");
  if (modern) {
    const t2 = await call("tools/list (2026-07-28)", { method: "tools/list", version: MODERN });
    done(t2, t2.status === 200 && Array.isArray(t2.message?.result?.tools), "tools/list on 2026-07-28 returned no tools array");
  }

  // 4. Every list the server advertises: a scanner calls each one, and an error marks the listing incomplete.
  for (const [cap, methods] of Object.entries(LISTS)) {
    if (!capabilities?.[cap]) continue;
    for (const method of methods) {
      const r = await call(method, { method, version });
      const field = method === "resources/templates/list" ? "resourceTemplates" : cap;
      done(r, r.status === 200 && Array.isArray(r.message?.result?.[field]), `"${cap}" is advertised in capabilities but ${method} has no ${field} array`);
    }
  }

  // 5. GET: a stateless server answers 405 (no event stream); a server with a stream answers text/event-stream.
  const get = await call("GET", { httpMethod: "GET" });
  done(get, get.status === 405 || get.status === 200, `GET answered ${get.status}: answer 405 (no stream) so clients do not wait on it`);

  const ok = steps.every((s) => s.ok || !s.required);
  return {
    measuredAt: now().toISOString(),
    url,
    userAgent,
    auth: key ? "key" : "none",
    ok,
    server: initResult?.serverInfo ?? discoverInfo ?? null,
    protocol: { modern, legacy: init.ok, negotiated: version, ...(repeats && { repeats }) },
    capabilities: Object.keys(capabilities ?? {}),
    tools: toolFacts(toolList),
    steps,
  };
}
