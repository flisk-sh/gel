import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

// gel distribute --dry-run: read a repo's one contract (docs/capabilities.json) and print what every
// distribution surface would be generated from it, next to what the repo has by hand today.
// Nothing is written, fetched or published.

const read = (root, f) => { try { return readFileSync(join(root, f), "utf8"); } catch { return null; } };
const json = (root, f) => { const t = read(root, f); if (t === null) return null; try { return JSON.parse(t); } catch { return undefined; } };
const snake = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");

// The contract: { service, origin, auth, capabilities: [{ id, title, does, input, endpoint, output }] }.
export function readContract(root) {
  const c = json(root, "docs/capabilities.json");
  if (c === null) return { error: "no docs/capabilities.json: nothing to distribute from" };
  if (c === undefined) return { error: "docs/capabilities.json is not valid JSON" };
  const problems = [];
  if (!c.service) problems.push("missing service");
  if (!c.origin) problems.push("missing origin");
  if (!Array.isArray(c.capabilities) || !c.capabilities.length) problems.push("no capabilities");
  // a capability with no endpoint is not an HTTP call (a page, a skill): it only needs an id and a sentence; it gets no MCP tool or CLI command
  for (const k of c.capabilities ?? []) {
    for (const f of ["id", "does"]) if (!k[f]) problems.push(`capability ${k.id ?? "?"}: missing ${f}`);
  }
  return problems.length ? { error: problems.join("; "), contract: c } : { contract: c };
}

// An MCP tool per capability. A capability with no method is a GET (assumed, and said so): read-only hint.
export function mcpTools(c) {
  return c.capabilities.filter((k) => k.endpoint).map((k) => {
    const method = String(k.method ?? "GET").toUpperCase();
    const props = Object.fromEntries(Object.entries(k.input ?? {}).map(([n, d]) => [n, { type: "string", description: String(d) }]));
    return {
      name: snake(k.id),
      description: k.does,
      inputSchema: { type: "object", properties: props, required: Object.keys(props) },
      annotations: { readOnlyHint: method === "GET", destructiveHint: method === "DELETE", openWorldHint: true },
      method,
      methodAssumed: !k.method,
      endpoint: k.endpoint,
    };
  });
}

// What the repo already has by hand, per surface.
function handBuilt(root, c) {
  const out = {};
  const pkgs = [];
  for (const d of ["", ...["packages", "plugins"].flatMap((p) => (existsSync(join(root, p)) ? readdirSync(join(root, p)).map((n) => `${p}/${n}`) : []))]) {
    const p = json(root, join(d, "package.json"));
    if (p && p.name) pkgs.push({ dir: d || ".", pkg: p });
  }
  const cli = pkgs.find((x) => x.pkg.bin);
  out.cli = cli ? { where: `${cli.dir}/package.json`, name: cli.pkg.name, bin: Object.keys(typeof cli.pkg.bin === "string" ? { [cli.pkg.name]: 1 } : cli.pkg.bin) } : null;
  out.sdk = pkgs.find((x) => /sdk|client/i.test(x.pkg.name)) ? { where: "package" } : null;
  out.action = existsSync(join(root, "action.yml")) ? { where: "action.yml" } : null;
  out.listing = existsSync(join(root, "server.json")) ? { where: "server.json" } : null;
  let mcp = null;
  for (const p of existsSync(join(root, "plugins")) ? readdirSync(join(root, "plugins")) : []) {
    const m = json(root, `plugins/${p}/.mcp.json`);
    const s = m?.mcpServers && Object.entries(m.mcpServers)[0];
    if (s) mcp = { where: `plugins/${p}/.mcp.json`, name: s[0], url: s[1].url };
  }
  out.mcp = mcp;
  out.website = existsSync(join(root, "public", "index.html")) || /^https?:/.test(c.origin ?? "") ? { where: c.origin } : null;
  return out;
}

export function plan(root) {
  const { contract: c, error } = readContract(root);
  if (error) return { ok: false, error, surfaces: [] };
  const tools = mcpTools(c);
  const callable = c.capabilities.filter((k) => k.endpoint);
  const skipped = c.capabilities.filter((k) => !k.endpoint).map((k) => k.id);
  const have = handBuilt(root, c);
  const mcpUrl = `${c.origin.replace(/\/$/, "")}/mcp`;
  const surfaces = [];
  const add = (surface, would, today, status, note) => surfaces.push({ surface, would, today, status, note });

  add("api", `${callable.length} endpoint(s) described by the contract`, callable.map((k) => k.endpoint).join(", ") || null, "contract", skipped.length ? `no endpoint, so no tool or command: ${skipped.join(", ")}` : "the contract is the API description; no OpenAPI spec to check with api-contract");
  add("mcp", `remote server at ${mcpUrl}, tools: ${tools.map((t) => t.name).join(", ")}`,
    have.mcp ? `${have.mcp.name} at ${have.mcp.url} (${have.mcp.where})` : null,
    !have.mcp ? "missing" : have.mcp.url === mcpUrl ? "same url" : "differs",
    tools.some((t) => t.methodAssumed) ? "method not in the contract: GET assumed, readOnlyHint set" : "annotations read from the method");
  add("cli", `${c.service} ${callable.map((k) => `${k.id} ${Object.keys(k.input ?? {}).map((n) => `--${n}`).join(" ")}`.trim()).join(" | ")}`,
    have.cli ? `${have.cli.name} (bin ${have.cli.bin.join(", ")})` : null, have.cli ? "exists" : "missing", "a generic runtime would read the contract; no per-repo code");
  add("sdk", `typed client: ${callable.map((k) => snake(k.id)).join(", ")}`, have.sdk ? "package" : null, have.sdk ? "exists" : "missing", "generated from the contract on release");
  add("action", "GitHub Action wrapping the CLI", have.action?.where ?? null, have.action ? "exists" : "missing", "");
  add("listing", `server.json for the MCP registry (${mcpUrl}) and a Toolradar entry`, have.listing?.where ?? null, have.listing ? "exists" : "missing", "files only; submitting stays a person's call");
  add("website", `llms.txt and a capability page for ${c.origin}`, have.website?.where ?? null, have.website ? "exists" : "missing", "");
  return { ok: true, service: c.service, origin: c.origin, tools, surfaces };
}

export function render(p) {
  if (!p.ok) return `gel distribute: ${p.error}`;
  const lines = [`gel distribute --dry-run: ${p.service} (${p.origin}), ${p.tools.length} capability(ies). Nothing was written.`, ""];
  for (const s of p.surfaces) {
    lines.push(`${s.surface.padEnd(8)} ${s.status.padEnd(9)} would: ${s.would}`);
    lines.push(`${"".padEnd(8)} ${"".padEnd(9)} today: ${s.today ?? "none"}${s.note ? `  (${s.note})` : ""}`);
  }
  return lines.join("\n");
}
