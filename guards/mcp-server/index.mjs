// No node imports here: this file also runs in a browser. An MCP server that directories and clients can verify: the lessons in
// docs/mcp-connectors.md, as rules. Two kinds of check:
//   source:  every tool has a title, a description of at least `min_description` characters (20, Tedix's bar) and annotations;
//            every list named in `capabilities` has a handler; both the 2026-07-28 `server/discover` and the legacy `initialize`
//            are answered. Skipped where the repo depends on an MCP SDK server package, which answers the handshake itself.
//   probe:   traffic cannot be judged from source, so the guard reads a MEASUREMENT written by
//            `gel mcp-probe --url https://host/mcp --write docs/bench/mcp-probe.json` (it connects as a scanner does):
//   "mcp_server": {
//     "url": "https://host/mcp",          // the live endpoint; with it the probe file is required
//     "result": "docs/bench/mcp-probe.json",   // optional, default docs/bench/mcp-probe.json
//     "max_age_days": 7,                  // optional, default 7
//     "min_description": 20               // optional, default 20
//   }
// It applies when docs/gel.json has "mcp_server", or when a source file routes /mcp. An archived repo needs nothing.
import { benchFile } from "../../lib/bench-dir.mjs";
export const name = "mcp-server";

const SOURCE = /\.(m?[jt]s|[jt]sx)$/;
const SKIP = /(?:(?:^|\/)(?:node_modules|dist|build|tests?|test-support|fixtures|__tests__|e2e|\.wrangler)\/)|(?:\.(?:test|spec|d)\.[cm]?[jt]s$)/;
// The way a server routes its endpoint (the same rule as agent-readiness).
export const MCP_ROUTE = /(?:\b(?:pathname|path|url)\s*={2,3}\s*["'`]\/mcp["'`]|\.(?:all|post|get|use|route)\(\s*["'`]\/mcp["'`])/;
const SDK = /"@modelcontextprotocol\/(?:sdk|server)"/;
export const code = (text) => text.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " ")).replace(/(^|[^:"'`\\])\/\/.*$/gm, "$1");
// Code a generator writes for another app: a template literal that spans lines. flisk-sh/flisk-cli's
// backend-frameworks/mcp.ts returns a whole MCP server as one, and its `path === '/mcp'` is that app's route, not
// flisk-cli's (flisk-sh/gel#336). Blanked, newlines kept, so line numbers still match.
const TEMPLATE = /`(?:\\[\s\S]|[^`\\])*`/g;
export const served = (text) => code(text).replace(TEMPLATE, (m) => (m.includes("\n") ? m.replace(/[^\n]/g, " ") : m));
const lineAt = (text, i) => text.slice(0, i).split("\n").length;
// `name: "check_packages"`: a string-valued name. A property `name: { type: "string" }` in a schema does not match.
const NAME = /\bname\s*:\s*(["'`])([A-Za-z][\w.-]*)\1/g;
const REGISTER = /\b(?:registerTool|tool)\(\s*(["'`])([A-Za-z][\w.-]*)\1\s*,/g;
const DESCRIPTION = /\bdescription\s*:\s*(["'`])((?:\\.|(?!\1)[\s\S])*)\1/;
const LISTS = { resources: "resources/list", prompts: "prompts/list" };

/** Pure: the tool definitions in one source file, as { name, line, title, description, annotations }. */
export function toolsIn(text) {
  const src = code(text);
  // the MCP SDK style, server.registerTool("name", { description, inputSchema }), starts a tool too
  const marks = [...src.matchAll(NAME), ...src.matchAll(REGISTER)].map((m) => ({ name: m[2], at: m.index })).sort((a, b) => a.at - b.at);
  const out = [];
  for (let i = 0; i < marks.length; i++) {
    const block = src.slice(marks[i].at, marks[i + 1]?.at ?? src.length);
    const schema = block.search(/\binputSchema\s*:/);
    if (schema < 0) continue;
    // the tool's own fields come before its schema; annotations may come after it
    const head = block.slice(0, schema);
    const d = DESCRIPTION.exec(head);
    const ref = /\bdescription\s*(?::\s*[A-Za-z_$][\w$.]*\s*[,}\n]|,)/.test(head) && !d; // description: SOME_CONST, or shorthand
    out.push({
      name: marks[i].name,
      line: lineAt(src, marks[i].at),
      title: /\btitle\s*:/.test(block),
      description: d ? d[2].replace(/\$\{[^}]*\}/g, "N").replace(/\s+/g, " ").trim() : ref ? null : "",
      annotations: /\bannotations\s*:/.test(block),
    });
  }
  return out;
}

/** Pure: the keys of every `capabilities: { ... }` object literal in a source file. */
export function advertised(text) {
  const keys = new Set();
  for (const m of code(text).matchAll(/\bcapabilities\s*:\s*\{([^{}]*(?:\{[^{}]*\}[^{}]*)*)\}/g))
    for (const k of m[1].matchAll(/(?:^|[,{\s])["']?(resources|prompts|tools|logging|completions)["']?\s*:/g)) keys.add(k[1]);
  return keys;
}

export function run({ cfg, files, read, ctx }) {
  if (cfg?.status === "archived") return { pass: true, findings: [] };
  const c = cfg?.mcp_server;
  const declared = c != null && typeof c === "object";
  const list = files ?? [];
  const sources = list.filter((f) => SOURCE.test(f) && !SKIP.test(f));
  const text = new Map();
  const get = (f) => { if (!text.has(f)) text.set(f, read?.(f) ?? ""); return text.get(f); };
  const routeFile = sources.find((f) => MCP_ROUTE.test(served(get(f))));
  if (!declared && !routeFile) return { pass: true, findings: [] };
  const findings = [];
  const add = (file, line, message) => findings.push({ file, line, message: `mcp server: ${message}` });
  const minDesc = Number(c?.min_description) > 0 ? Number(c.min_description) : 20;

  // --- source ---
  for (const f of sources) {
    for (const t of toolsIn(get(f))) {
      if (t.description === "") add(f, t.line, `tool "${t.name}" has no description: models pick tools by it, and directories score tools without one as undescribed`);
      else if (t.description != null && t.description.length < minDesc) add(f, t.line, `tool "${t.name}" has a ${t.description.length}-character description (at least ${minDesc}): say when to use it and what it returns`);
      if (!t.title) add(f, t.line, `tool "${t.name}" has no title: clients and directories show the title, not the name`);
      if (!t.annotations) add(f, t.line, `tool "${t.name}" has no annotations: say readOnlyHint, destructiveHint and openWorldHint so clients know what it may change`);
    }
  }
  const sdk = list.filter((f) => /(^|\/)package\.json$/.test(f) && !/node_modules\//.test(f)).some((f) => SDK.test(get(f)));
  if (!sdk && routeFile) {
    const all = sources.map(get).join("\n");
    for (const f of sources) {
      const caps = advertised(get(f));
      for (const [cap, method] of Object.entries(LISTS))
        if (caps.has(cap) && !all.includes(`"${method}"`) && !all.includes(`'${method}'`))
          add(f, 1, `"${cap}" is advertised in capabilities but nothing answers ${method}: scanners call every advertised list and mark the listing incomplete when one fails; drop "${cap}" or answer it`);
    }
    if (!/["'`]initialize["'`]/.test(all)) add(routeFile, 1, `nothing answers "initialize": clients before 2026-07-28 (most of them today) cannot connect`);
    if (!/["'`]server\/discover["'`]/.test(all)) add(routeFile, 1, `nothing answers "server/discover": 2026-07-28 clients and scanners in auto mode try it first; answer it with supportedVersions, capabilities and serverInfo`);
  }

  // --- probe ---
  const at = (message) => add("docs/gel.json", 0, message);
  if (!declared || typeof c.url !== "string" || !c.url) {
    at(`${routeFile ?? "this repo"} serves MCP but docs/gel.json has no "mcp_server": {"url": "https://host/mcp"}: add it and commit \`gel mcp-probe --url <it> --write docs/bench/mcp-probe.json\``);
    return { pass: false, findings };
  }
  const resultFile = benchFile(typeof c.result === "string" && c.result.trim() ? c.result.trim() : "docs/bench/mcp-probe.json", list);
  const raw = list.includes(resultFile) ? read?.(resultFile) : null;
  if (raw == null) { at(`"${resultFile}" is missing: run \`gel mcp-probe --url ${c.url} --write ${resultFile}\` and commit it`); return { pass: false, findings }; }
  let r;
  try { r = JSON.parse(raw); } catch { at(`${resultFile} is not valid JSON`); return { pass: false, findings }; }
  if (r?.url && r.url !== c.url) at(`${resultFile} probed ${r.url}, not ${c.url}: probe the declared URL`);
  const now = ctx?.now ? Date.parse(ctx.now) : Date.now();
  const when = Date.parse(r?.measuredAt);
  const maxDays = c.max_age_days ?? 7;
  if (Number.isNaN(when)) at(`${resultFile} has no "measuredAt" date`);
  else if (now - when > maxDays * 86400000) at(`probed ${Math.floor((now - when) / 86400000)} days ago (limit ${maxDays}): probe again`);
  const steps = Array.isArray(r?.steps) ? r.steps : [];
  if (!steps.length) at(`${resultFile} has no "steps"`);
  for (const s of steps) {
    if (s.waf) at(`${s.step}: blocked by ${s.waf} (HTTP 403). Scanners and Claude call from cloud addresses; take /mcp out of bot and WAF rules`);
    else if (!s.ok && s.required !== false) at(`${s.step} failed${s.status ? ` (HTTP ${s.status})` : ""}: ${s.error ?? "no answer"}`);
  }
  // A client in auto mode tries server/discover first; a server that answers only initialize is "legacy only" to
  // directories that score the 2026-07-28 handshake (docs/mcp-connectors.md, "Speak both eras").
  if (r?.protocol?.legacy && r.protocol.modern === false) {
    const d = steps.find((s) => s.step === "discover");
    at(`the live server speaks only the legacy initialize handshake${d?.error ? ` (server/discover: ${d.error})` : ""}: answer server/discover with supportedVersions ["2026-07-28", ...] as well`);
  }
  const tools = Array.isArray(r?.tools) ? r.tools : [];
  if (steps.some((s) => s.step === "tools/list" && s.ok) && tools.length === 0) at(`tools/list answered no tools: directories show "0 tools" and score no tool metadata`);
  for (const t of tools) if (Number(t.descriptionLength) < minDesc) at(`the live tool "${t.name}" has a ${t.descriptionLength}-character description (at least ${minDesc})`);
  return { pass: findings.length === 0, findings };
}
