export const name = "mcp-versions";

// mcp-versions (ADR 0085, ADR 0095): which MCP protocol versions a server offers. Three findings, read from the source:
//   1. initialize says the client's version back without checking it, so the server claims versions it does not speak.
//      A stored probe says the same in "protocol.repeats".
//   2. server/discover offers other versions than initialize answers.
//   3. the server offers another list than "mcp_versions" of docs/gel.json (a house sets it for its repositories).
// A version that comes from elsewhere (another file, an SDK) is not guessed at. Offline, reads the files only.

import { served } from "../mcp-server/index.mjs";

const SOURCE = /\.[cm]?[jt]sx?$/i;
const SKIP = /(?:(?:^|\/)(?:bench|tests?|__tests__|fixtures|testdata)\/)|(?:\.test\.[cm]?[jt]sx?$)/i;
// only a server compares a method with these; a client sends them
const SERVER = /(?:\bcase\s+|[=!]={1,2}\s*)["'](?:initialize|server\/discover)["']/;
const MODERN = "2026-07-28"; // stateless: offered by server/discover, never answered by initialize
const VERSION = /^\d{4}-\d{2}-\d{2}$/;
const PROBE = "docs/bench/mcp-probe.json";
const lineAt = (text, i) => text.slice(0, i).split("\n").length;

/** The versions a list in the source holds: strings, names of constants and spreads of other lists. null when one is unknown. */
function items(body, code, seen) {
  const out = [];
  for (const raw of body.split(",")) {
    const item = raw.trim();
    if (!item) continue;
    const found = /^(["'`])(.*)\1$/.exec(item);
    const values = found ? [found[2]] : constant(item.replace(/^\.\.\./, ""), code, seen);
    if (!values?.every((v) => VERSION.test(v))) return null;
    out.push(...values);
  }
  return out;
}

/** What a constant of the same file holds, as a list of versions. */
function constant(id, code, seen = new Set()) {
  if (!/^[A-Za-z_$][\w$]*$/.test(id) || seen.has(id)) return null;
  seen.add(id);
  const at = new RegExp(`\\b(?:const|let|var)\\s+${id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b[^=\\n]*=[ \\t]*`).exec(code);
  if (!at) return null;
  const rest = code.slice(at.index + at[0].length);
  const list = /^(?:Object\.freeze\(\s*|new Set\(\s*)?\[([^\][]*)\]/.exec(rest);
  if (list) return items(list[1], code, seen);
  const string = /^(["'`])(\d{4}-\d{2}-\d{2})\1/.exec(rest);
  return string ? [string[2]] : null;
}

/** server/discover: the list after "supportedVersions:". */
function discovered(code) {
  const at = /\bsupportedVersions\s*:\s*/.exec(code);
  if (!at) return null;
  const rest = code.slice(at.index + at[0].length);
  const list = /^\[([^\][]*)\]/.exec(rest);
  const values = list ? items(list[1], code, new Set()) : constant(/^[A-Za-z_$][\w$]*/.exec(rest)?.[0] ?? "", code);
  return values && { values, line: lineAt(code, at.index) };
}

/** initialize: every value written after "protocolVersion:". `echo` is the line where the request's value goes straight back. */
function answered(code) {
  const values = [];
  let echo = null, unknown = false, line = null;
  for (const at of code.matchAll(/(?<![\w$.])protocolVersion\s*:\s*/g)) {
    const rest = code.slice(at.index + at[0].length, at.index + at[0].length + 200);
    const literal = /^(["'`])(\d{4}-\d{2}-\d{2})\1/.exec(rest);
    const list = /^([A-Za-z_$][\w$]*)\.(?:includes|has)\(/.exec(rest);
    line ??= lineAt(code, at.index);
    if (/^(?:[\w$]+\??\.)*params\??\.protocolVersion\b/.test(rest)) echo ??= lineAt(code, at.index);
    else if (literal) values.push(literal[2]);
    else {
      const found = constant(list?.[1] ?? /^[A-Za-z_$][\w$]*(?=\s*[,}\n])/.exec(rest)?.[0] ?? "", code);
      if (found) values.push(...found);
      else unknown = true;
    }
  }
  return { echo, line, values: echo || unknown || !values.length ? null : values };
}

const sorted = (list) => [...new Set(list)].sort((a, b) => b.localeCompare(a));
const same = (a, b) => sorted(a).join() === sorted(b).join();
const shown = (list) => sorted(list).join(", ") || "none";

export function hitsFor(file, text, house) {
  const code = served(text);
  if (!SERVER.test(code)) return [];
  const discover = discovered(code), initialize = answered(code);
  const hits = [], add = (line, message) => hits.push({ file, line, message });
  if (initialize.echo) add(initialize.echo, "initialize says the client's protocol version back: answer one from the list this server speaks");
  const legacy = discover?.values.filter((v) => v !== MODERN);
  if (discover && initialize.values && !same(legacy, initialize.values))
    add(discover.line, `server/discover offers ${shown(legacy)} and initialize answers ${shown(initialize.values)}: offer the same versions`);
  // a server that only repeats has no list of its own to compare
  const offered = discover || initialize.values ? [...(discover?.values ?? []), ...(initialize.values ?? [])] : null;
  if (Array.isArray(house) && house.length && offered && !same(offered, house))
    add(discover?.line ?? initialize.line, `this server offers ${shown(offered)}: the list is ${shown(house)}`);
  return hits;
}

export function run({ files = [], cfg = {}, read }) {
  const findings = [];
  for (const f of files) {
    if (!SOURCE.test(f) || SKIP.test(f)) continue;
    const text = read(f);
    if (text != null) findings.push(...hitsFor(f, text.slice(0, 1_000_000), cfg.mcp_versions));
  }
  const probe = typeof cfg.mcp_server?.result === "string" ? cfg.mcp_server.result : PROBE;
  if (files.includes(probe)) {
    let repeats = false;
    try { repeats = JSON.parse(read(probe))?.protocol?.repeats === true; } catch { /* mcp-server reports a broken result */ }
    if (repeats) findings.push({ file: probe, line: 0, message: "the live server says an unsupported protocol version back to the client" });
  }
  return { pass: findings.length === 0, findings };
}
