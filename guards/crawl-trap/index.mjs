// No node imports here: this file also runs in a browser. `read(file)` returns file text or null.
// crawl-trap: a Cloudflare Worker builds pages from another site's API, one upstream call per address
// (`https://${lang}.wikipedia.org/...`), and its robots.txt invites crawlers into those addresses (`Allow: /wiki/`).
// The upstream has millions of pages, so a crawler never runs out of links and every page it reads is a Worker request.
// On the free plan the whole account has 100,000 requests a day: GPTBot walked Wikipedia through library.flisk.si from
// 2026-12-01 22:00 UTC, 6,000 requests an hour, and the account hit the limit the next morning, taking every Worker down.
// Applies when the repo has a wrangler config. robots.txt is read from committed files and from string literals in the
// source (a Worker that answers /robots.txt itself). A finding per allowed prefix, when any source builds an upstream URL.
// Tune in docs/gel.json: "crawl_trap": { "allow": ["/wiki/"] } for a prefix that is bounded on purpose (say why in a PR).
export const name = "crawl-trap";

const WRANGLER = /(^|\/)wrangler\.(toml|jsonc?)$/;
const SOURCE = /\.(m?[jt]s|[jt]sx)$/;
const SKIP = /(?:(?:^|\/)(?:node_modules|dist|build|tests?|__tests__|\.wrangler|scripts)\/)|(?:\.(?:test|spec)\.[jt]s$)/;
// A template URL whose host or path is filled in per request: `https://${lang}.wikipedia.org/...` or `https://api.x.com/page/${id}`.
const UPSTREAM = /`https?:\/\/([^`/\s]*)(?:\/[^`]*)?`/g;
// Allow lines with a real prefix: "Allow: /" and "Allow: /$" only open the home, and "Allow: /ja/$" opens that one page (a `$`
// ends the match), so none of them is a way into a corpus. In a source string the line ends at a quote or an escaped newline.
const ALLOW = /^\s*allow\s*:\s*(\/[^\s$*'"`\\]+)(?![^\s'"`\\]*\$)/gim;

const code = (text) => text.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/(^|\s)\/\/.*$/gm, "$1");

// Robots text as a crawler would read it: committed robots.txt files, or a source string that holds "User-agent:".
function robotsTexts(files, read) {
  const out = [];
  for (const f of files) {
    if (SKIP.test(f)) continue;
    if (/(^|\/)robots\.txt$/.test(f)) out.push({ file: f, text: read(f) ?? "" });
    else if (SOURCE.test(f)) {
      const src = read(f) ?? "";
      if (!/user-agent\s*:/i.test(src)) continue;
      for (const m of src.matchAll(/(['"`])((?:(?!\1)[^\\]|\\.)*user-agent\s*:(?:(?!\1)[^\\]|\\.)*)\1/gi))
        out.push({ file: f, text: m[2].replace(/\\n/g, "\n"), line: src.slice(0, m.index).split("\n").length });
    }
  }
  return out;
}

function upstreams(files, read, own) {
  const hosts = new Set();
  for (const f of files) {
    if (!SOURCE.test(f) || SKIP.test(f)) continue;
    for (const m of code(read(f) ?? "").matchAll(UPSTREAM)) {
      const url = m[0];
      if (!url.includes("${")) continue;
      const host = m[1].replace(/\$\{[^}]*\}/g, "*");
      if (!host || host === "*" || host.startsWith("localhost") || own.some((o) => host === o || host.endsWith(`.${o}`))) continue;
      hosts.add(host);
    }
  }
  return [...hosts];
}

// The Worker's own hosts, from wrangler routes: fetching yourself is not an upstream.
function ownHosts(files, read) {
  const hosts = [];
  for (const f of files.filter((f) => WRANGLER.test(f)))
    for (const m of (read(f) ?? "").matchAll(/pattern\s*[=:]\s*["']([^"'/*]+)/g)) hosts.push(m[1].replace(/^\*\.?/, ""));
  return hosts;
}

export function run({ cfg = {}, files = [], read = () => null }) {
  if (cfg?.status === "archived" || !files.some((f) => WRANGLER.test(f))) return { pass: true, findings: [] };
  const allowed = new Set((cfg.crawl_trap ?? cfg["crawl-trap"] ?? {}).allow ?? []);
  const hosts = upstreams(files, read, ownHosts(files, read));
  if (hosts.length === 0) return { pass: true, findings: [] };
  const findings = [];
  for (const r of robotsTexts(files, read)) {
    for (const m of r.text.matchAll(ALLOW)) {
      const prefix = m[1];
      if (allowed.has(prefix)) continue;
      findings.push({
        file: r.file,
        line: r.line ?? r.text.slice(0, m.index).split("\n").length,
        message: `robots.txt lets crawlers into ${prefix}, and this Worker builds pages from ${hosts.slice(0, 3).join(", ")} per request: a crawler can walk the whole upstream through the account's 100,000 Worker requests a day (GPTBot did this to library.flisk.si on 2026-12-01). Disallow ${prefix}, or list it in docs/gel.json "crawl_trap": {"allow": ["${prefix}"]} if it is bounded`,
      });
    }
  }
  return { pass: findings.length === 0, findings };
}
