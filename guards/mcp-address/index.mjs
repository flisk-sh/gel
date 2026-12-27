export const name = "mcp-address";

// mcp-address (ADR 0085, ADR 0094): an MCP server has one public address. Two findings:
//   1. a file names a retired address. "mcp_retired": [{ "old": "mcp.example.com", "new": "app.example.org/mcp", "why": "..." }]
//      in docs/gel.json lists them (a house sets the list for its repositories). The old address keeps answering: the check is
//      about what is published, so wrangler configs are not read for it.
//   2. a Worker serves /mcp on a second custom domain that is not listed as retired.
// Offline, reads the files only.

import { MCP_ROUTE, served } from "../mcp-server/index.mjs";
import { parseJsonc } from "../wrangler-observability/index.mjs";

const WRANGLER_FILE = /(?:^|\/)wrangler\.(?:toml|jsonc?)$/;
const TEXT = /\.(?:md|mdx|txt|html?|jsonc?|ya?ml|toml|[cm]?[jt]sx?|py|sh)$/i;
const SOURCE = /\.[cm]?[jt]sx?$/i;
// what says what was true then: changelogs, ADRs, stored test results; and test data (also a check's cases.json)
const SKIP = /(?:^|\/)(?:adr|bench|evidence|tests?|__tests__|fixtures|testdata)\/|(?:^|\/)(?:changelog|changes|history)[^/]*$|\.test\.[cm]?[jt]sx?$|(?:^|\/)cases\.json$|(?:^|\/)[^/]*lock[^/]*\.(?:json|ya?ml)$/i;

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const hostOf = (address) => String(address).replace(/^[a-z]+:\/\//i, "").split("/")[0].toLowerCase();
/** The entries of the list that can be used: each needs the old address and the new one. */
const listed = (list) => (Array.isArray(list) ? list : []).filter((e) => typeof e?.old === "string" && e.old.trim() && typeof e.new === "string");
/** The address as a whole: not part of a longer host name ("xmcp.example.com", "mcp.example.com.au"). */
const named = (old) => new RegExp(`(?<![\\w.-])${escape(old.replace(/^[a-z]+:\/\//i, ""))}(?![\\w-]|\\.\\w)`, "i");

export function hitsFor(file, text, list) {
  const entries = listed(list).map((e) => ({ ...e, re: named(e.old) }));
  // the file that holds the list names every old address
  if (!entries.length || text.includes('"mcp_retired"')) return [];
  return text.split("\n").flatMap((line, i) => entries.filter((e) => e.re.test(line))
    .map((e) => ({ file, line: i + 1, message: `${e.old} is a retired MCP address: publish ${e.new}` })));
}

/** The custom domains a wrangler config gives the Worker in production: environments are left out, and "www." is the same site. */
export function customHosts(file, text) {
  let routes;
  if (file.endsWith(".toml")) {
    const top = text.replace(/^[ \t]*#.*$/gm, "").split(/^[ \t]*\[\[?[ \t]*env\./m)[0];
    const blocks = [...(top.match(/\{[^{}]*\}/g) ?? []), ...top.split(/^[ \t]*(?=\[)/m).filter((s) => /^\[\[\s*routes\s*\]\]/.test(s))];
    routes = blocks.filter((b) => /\bcustom_domain\s*=\s*true\b/.test(b)).map((b) => /\bpattern\s*=\s*["']([^"']+)["']/.exec(b)?.[1]);
  } else {
    let config;
    try { config = parseJsonc(text); } catch { return []; }
    routes = [config?.routes, config?.route].flat().filter((r) => r?.custom_domain === true).map((r) => r.pattern);
  }
  return [...new Set(routes.filter(Boolean).map(hostOf))].filter((h) => !h.startsWith("www."));
}

const folder = (file) => file.slice(0, file.lastIndexOf("/") + 1);

/** The Workers that serve /mcp: a source file belongs to the deepest wrangler config above it. */
function secondHosts(files, read, list) {
  const configs = files.filter((f) => WRANGLER_FILE.test(f) && !SKIP.test(f)).sort((a, b) => folder(b).length - folder(a).length);
  const serving = new Set();
  for (const f of files) {
    if (!SOURCE.test(f) || SKIP.test(f)) continue;
    const config = configs.find((c) => f.startsWith(folder(c)));
    if (config && !serving.has(config) && MCP_ROUTE.test(served(read(f) ?? ""))) serving.add(config);
  }
  const retired = new Set(listed(list).map((e) => hostOf(e.old)));
  return [...serving].flatMap((file) => {
    const [first, ...more] = customHosts(file, read(file) ?? "").filter((h) => !retired.has(h));
    return more.map((host) => ({ file, line: 0, message: `this Worker serves /mcp on ${first} and on ${host}: publish one and list the other in mcp_retired` }));
  });
}

export function run({ files = [], cfg = {}, read }) {
  const findings = secondHosts(files, read, cfg.mcp_retired);
  if (listed(cfg.mcp_retired).length) {
    for (const f of files) {
      if (!TEXT.test(f) || SKIP.test(f) || WRANGLER_FILE.test(f)) continue;
      const text = read(f);
      if (text != null) findings.push(...hitsFor(f, text.slice(0, 1_000_000), cfg.mcp_retired));
    }
  }
  return { pass: findings.length === 0, findings };
}
