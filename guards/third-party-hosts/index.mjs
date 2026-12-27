// No node imports here: this file also runs in a browser. `read(file)` returns the file text or null.
//
// third-party-hosts (ADR 0022, rule 4 of ADR 0020): a page that loads a font, a stylesheet or a script from another company's server
// sends the visitor's address to that company just to draw the page. This guard lists those loads in what a repo serves: .html, .css, and
// the HTML and CSS held in code strings (a Worker that returns a page). Own hosts are not third parties: "own_hosts": ["example.com"] in
// docs/gel.json, with their subdomains (a house sets them for its repositories). It differs from sri-integrity, which asks for a hash on a remote tag and so accepts the load; this one asks for no load.
//   link rel=stylesheet|preload|modulepreload|prefetch|preconnect|dns-prefetch href=<other host>, <script src=<other host>>,
//   @import <other host>, and url(<other host>) of a font file or a font host.
// A host a repo needs on purpose goes in docs/gel.json with a reason for each:
//   "third_party_hosts": { "allow": [{ "host": "js.stripe.com", "reason": "payments must load from Stripe" }] }
// An entry with no reason is a finding. A host matches itself and its subdomains. Starts as "report" (ADR 0022); `gel fix third-party-hosts`
// downloads the files, with their licences, and rewrites the links.
export const name = "third-party-hosts";

const isOwn = (host, own) => ["localhost", ...(Array.isArray(own) ? own : [])].some((o) => typeof o === "string" && o && (host === o.toLowerCase() || host.endsWith(`.${o.toLowerCase()}`)));
const SKIP_DIR = /(^|\/)(node_modules|vendor|dist|dist-worker|build|\.wrangler|tests?|__tests__|fixtures?|bench|docs\/bench|out)\//;
const PAGE = /\.(?:html?|css|[cm]?[jt]sx?)$/i;
const HOST_RE = "(?:https?:)?\\/\\/([a-z0-9][a-z0-9.-]{0,251}\\.[a-z]{2,})";
const FONT_HOSTS = /(^|\.)(fonts\.googleapis\.com|fonts\.gstatic\.com|fonts\.bunny\.net|use\.typekit\.net|api\.fontshare\.com|cdn\.fontshare\.com|use\.fontawesome\.com)$/i;
const RELS = /\b(?:stylesheet|preload|modulepreload|prefetch|preconnect|dns-prefetch)\b/i;
const TAG = /<(link|script)\b[^<>]{0,2000}>/gi;
const CSS_IMPORT = new RegExp(`@import\\s+(?:url\\(\\s*)?['"]?${HOST_RE}[^'")\\s;]{0,500}`, "gi");
const CSS_URL = new RegExp(`url\\(\\s*['"]?${HOST_RE}([^'")\\s]{0,500})`, "gi");
const attr = (tag, a) => new RegExp(`\\b${a}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i").exec(tag)?.slice(1).find((x) => x != null);

const kindOf = (host, rel, tagName) => (tagName === "link" && /preconnect|dns-prefetch/i.test(rel ?? "") ? "connection hint" : FONT_HOSTS.test(host) ? "font" : tagName === "script" ? "script" : "style");

/** Every load from another host in one file's text: [{ line, host, url, kind, tag }]. `own`: hosts that are ours. Bounded: each tag is read to 2000 characters. */
export function refsOf(text, own = []) {
  const out = [];
  const lineOf = (i) => text.slice(0, i).split("\n").length;
  for (const m of text.matchAll(TAG)) {
    const tag = m[0], tagName = m[1].toLowerCase();
    const url = attr(tag, tagName === "script" ? "src" : "href");
    const host = url && new RegExp(`^${HOST_RE}`, "i").exec(url)?.[1]?.toLowerCase();
    if (!host) continue;
    const rel = attr(tag, "rel");
    if (tagName === "link" && !(rel && RELS.test(rel))) continue;
    out.push({ line: lineOf(m.index), host, url, kind: kindOf(host, rel, tagName), tag, index: m.index });
  }
  // start and end: where the address sits in the text, for the fixer
  const span = (m, url) => ({ index: m.index, start: m.index + m[0].length - url.length, end: m.index + m[0].length });
  for (const m of text.matchAll(CSS_IMPORT)) { const url = m[0].replace(/^@import\s+(?:url\(\s*)?['"]?/i, ""); out.push({ line: lineOf(m.index), host: m[1].toLowerCase(), url, kind: FONT_HOSTS.test(m[1]) ? "font" : "style", import: true, ...span(m, url) }); }
  for (const m of text.matchAll(CSS_URL)) {
    const host = m[1].toLowerCase();
    if (FONT_HOSTS.test(host) || /\.(?:woff2?|ttf|otf|eot)(?:[?#]|$)/i.test(m[2])) { const url = m[0].replace(/^url\(\s*['"]?/i, ""); out.push({ line: lineOf(m.index), host, url, kind: "font", ...span(m, url) }); }
  }
  // an @import url(...) is also a url(...): one load, one entry
  return out.filter((r) => !isOwn(r.host, own) && !out.some((o) => o !== r && o.import && !r.import && o.end === r.end));
}

/** The allow list of docs/gel.json: { entries: [{ host, reason }], bad: [host or index of an entry with no reason] }. */
export function allowOf(cfg) {
  const list = cfg?.third_party_hosts?.allow;
  const entries = [], bad = [];
  for (const [i, e] of (Array.isArray(list) ? list : []).entries()) {
    const host = typeof e === "string" ? e : e?.host;
    const reason = typeof e === "string" ? "" : String(e?.reason ?? "").trim();
    if (typeof host !== "string" || !host.trim()) { bad.push(`entry ${i + 1}`); continue; }
    if (!reason) bad.push(host); else entries.push({ host: host.trim().toLowerCase(), reason });
  }
  return { entries, bad };
}
const allowed = (host, entries) => entries.some((e) => host === e.host || host.endsWith(`.${e.host}`));

export function hitsFor(file, text, entries = [], own = []) {
  if (!PAGE.test(file) || SKIP_DIR.test(file) || /\.(?:test|spec)\.[a-z]+$/i.test(file)) return [];
  return refsOf(text, own).filter((r) => !allowed(r.host, entries)).map((r) => ({
    file, line: r.line,
    message: `third-party-hosts: this ${r.kind} comes from ${r.host}, which gets each visitor's address just to draw the page. Serve it from our own host (gel fix third-party-hosts), or allow it in docs/gel.json third_party_hosts.allow with a reason`,
  }));
}

export function run({ files, read, cfg = {} }) {
  const { entries, bad } = allowOf(cfg);
  const findings = bad.map((h) => ({ file: "docs/gel.json", line: 1, message: `third-party-hosts: the allow entry for ${h} has no reason. Say why the page must load it from there` }));
  for (const f of files) {
    if (!PAGE.test(f) || SKIP_DIR.test(f)) continue;
    const text = read(f);
    if (text != null) findings.push(...hitsFor(f, text.slice(0, 1_000_000), entries, cfg.own_hosts));
  }
  return { pass: findings.length === 0, findings };
}
