// No node imports here: this file also runs in a browser. `read(file)` returns file text or null.
// privacy-page: a Cloudflare Worker repo (wrangler.toml, .json or .jsonc at the root) with no static site (no index.html in public/, site/,
// static/ or the root: legal-pages judges those) serves its pages from code, so legal-pages never sees it. It needs a privacy page:
// PRIVACY.md at the root, docs/privacy.md, or a `/privacy` route in the code. A PRIVACY.md that GEL generated (it carries a
// `gel:privacy facts=<hash>` marker) is also reported when the facts it was written from have changed (stale). A PRIVACY.md a person wrote is never judged.
// The facts (collectFacts) are the only source of the generated page (lib/fix-privacy-page.mjs): tables and columns from migrations/*.sql,
// cookie names and lifetimes, third-party hosts the code calls or loads, public wording, sign-in. Whole tree.
// Tune in docs/gel.json: "privacy_page": { "skip": true } for a repo that is not public.
export const name = "privacy-page";

const SITE_ROOTS = ["public", "site/public", "site", "static", "."];
const CODE = /\.(?:[cm]?[jt]s|[jt]sx)$/;
const isTest = (f) => /(^|\/)(node_modules|tests?|__tests__|fixtures?|dist|build|\.wrangler)\//.test(f) || /\.(?:test|spec)\.[a-z]+$/.test(f);
const code = (files) => files.filter((f) => CODE.test(f) && !isTest(f));
export const isWorker = (files) => files.some((f) => /^wrangler\.(?:toml|jsonc?)$/.test(f));
const hasSite = (files) => SITE_ROOTS.some((r) => files.includes(r === "." ? "index.html" : `${r}/index.html`));

// Small stable hash (FNV-1a, 32 bit): the marker only has to change when the facts do.
const hash = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, "0"); };
const byName = (a, b) => a.localeCompare(b, "en");
const uniq = (a) => [...new Set(a)].sort(byName);
const NOISE_HOSTS = /(^|\.)(w3\.org|schema\.org|sitemaps\.org|example\.(com|org|net)|localhost|modelcontextprotocol\.io|json-schema\.org|cloudflare\.com|ogp\.me)$/i;

// Tables and columns from the SQL migrations (D1): CREATE TABLE and ALTER TABLE ... ADD COLUMN.
function tablesOf(sqlFiles, read) {
  const t = {};
  for (const f of sqlFiles) {
    const sql = (read(f) ?? "").replace(/--[^\n]*/g, " ").replace(/\/\*[\s\S]*?\*\//g, " ");
    for (const m of sql.matchAll(/CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?[`"']?(\w+)[`"']?\s*\(/gi)) {
      let depth = 1, i = m.index + m[0].length, cur = "";
      const parts = [];
      for (; i < sql.length && depth > 0; i++) {
        const c = sql[i];
        if (c === "(") depth++; else if (c === ")") { depth--; if (depth === 0) break; }
        if (c === "," && depth === 1) { parts.push(cur); cur = ""; } else cur += c;
      }
      parts.push(cur);
      t[m[1]] = [...(t[m[1]] ?? []), ...parts.map((p) => /^\s*[`"']?(\w+)[`"']?/.exec(p)?.[1]).filter((c) => c && !/^(PRIMARY|UNIQUE|FOREIGN|CHECK|CONSTRAINT|KEY)$/i.test(c))];
    }
    for (const m of sql.matchAll(/ALTER\s+TABLE\s+[`"']?(\w+)[`"']?\s+ADD\s+(?:COLUMN\s+)?[`"']?(\w+)[`"']?/gi)) t[m[1]] = [...(t[m[1]] ?? []), m[2]];
  }
  return Object.fromEntries(Object.keys(t).sort(byName).map((k) => [k, uniq(t[k])]));
}

// What the code does, as plain data. Only things found in the text; nothing is guessed.
export function collectFacts(files, read) {
  const src = code(files);
  const texts = src.map((f) => [f, read(f) ?? ""]);
  const wr = files.filter((f) => /^wrangler\.(?:toml|jsonc?)$/.test(f)).map((f) => read(f) ?? "").join("\n");
  const all = texts.map(([, t]) => t).join("\n") + "\n" + wr;

  const sql = files.filter((f) => /(^|\/)migrations\/.+\.sql$/.test(f)).sort();
  const tables = tablesOf(sql, read);

  const names = [];
  for (const m of all.matchAll(/['"`]((?:__Host-|__Secure-)[\w-]+)['"`]/g)) names.push(m[1]);
  for (const line of all.split("\n")) if (/set-?cookie|cookies?\.set|cookie\s*[:=]/i.test(line)) for (const m of line.matchAll(/['"`]([A-Za-z][\w-]*)['"`]/g)) if (!/^(set-cookie|content-type|cache-control)$/i.test(m[1]) && /[_]|^__/.test(m[1])) names.push(m[1]);
  for (const m of all.matchAll(/['"`]([\w-]+)=(?:\$\{|[^'"`;]*;\s*(?:Path|HttpOnly|Max-Age))/g)) if (/[_-]/.test(m[1])) names.push(m[1]);
  const lifetimes = [];
  const consts = Object.fromEntries([...all.matchAll(/\bconst\s+([A-Z_]+)\s*=\s*(\d+)\b/g)].map((m) => [m[1], Number(m[2])]));
  const seconds = (n) => (n % 86400 === 0 ? `${n / 86400} day${n / 86400 === 1 ? "" : "s"}` : n % 3600 === 0 ? `${n / 3600} hour${n / 3600 === 1 ? "" : "s"}` : `${n} seconds`);
  if (names.length) {
    for (const line of all.split("\n")) {
      if (!/cookie|HttpOnly|SameSite/i.test(line)) continue; // a cache header has max-age too: only cookie lines count
      for (const m of line.matchAll(/Max-Age=(\d+)/gi)) if (Number(m[1]) > 0) lifetimes.push(seconds(Number(m[1])));
      for (const m of line.matchAll(/\b([A-Z_]+|\d+)\s*\*\s*86400\b/g)) { const n = /^\d+$/.test(m[1]) ? Number(m[1]) : consts[m[1]]; if (n) lifetimes.push(seconds(n * 86400)); }
    }
  }

  const hosts = [];
  for (const m of all.matchAll(/\bfetch\([^)'"`]*['"`]https?:\/\/([a-z0-9.-]+\.[a-z]{2,})/gi)) hosts.push(m[1].toLowerCase());
  for (const m of all.matchAll(/<script\b[^>]*\bsrc\s*=\s*["']https?:\/\/([a-z0-9.-]+\.[a-z]{2,})/gi)) hosts.push(m[1].toLowerCase());
  for (const m of all.matchAll(/<(?:link|img|iframe)\b[^>]*\b(?:href|src)\s*=\s*["']https?:\/\/([a-z0-9.-]+\.[a-z]{2,})/gi)) if (/\b(?:rel\s*=\s*["']stylesheet|<img|<iframe)/i.test(m[0])) hosts.push(m[1].toLowerCase());
  // Hosts a Content-Security-Policy lets the page send data to (connect-src), e.g. where an analytics script reports.
  for (const m of all.matchAll(/\bconnect-src\b([^;"`\n]*)/g)) for (const h of m[1].matchAll(/https?:\/\/([a-z0-9.-]+\.[a-z]{2,})/gi)) hosts.push(h[1].toLowerCase());
  const thirdParty = uniq(hosts.filter((h) => !NOISE_HOSTS.test(h)));
  const scripts = uniq([...all.matchAll(/<script\b[^>]*\bsrc\s*=\s*["'](https?:\/\/[a-z0-9.-]+\.[a-z]{2,}[^"'\s]*)/gi)].map((m) => m[1].replace(/^https?:\/\//, "")));

  const signIn = /login\.flisk\.si/.test(all) ? { host: "login.flisk.si", github: /github/i.test(all) || sql.some((f) => /github/i.test(read(f) ?? "")) } : /github\.com\/login\/oauth/.test(all) ? { host: "github.com", github: true } : null;

  const said = [];
  for (const m of all.matchAll(/(?:^|[\s"'`>*/#])([A-Z][^.\n"'`{};=<>]{0,110}\bpublic\b[^.\n"'`{};=<>]{0,90})\./g)) if (/\b(events?|board|record|log|jobs?|profiles?|pages?)\b/i.test(m[1]) && !/\b(HTTP|GET|POST|class|interface|export)\b/.test(m[1])) said.push(`${m[1].trim()}.`);
  const publicText = uniq(said).slice(0, 4);

  return { tables, cookies: uniq(names), lifetimes: uniq(lifetimes), thirdParty, scripts, signIn, publicText };
}
export const factsHash = (facts) => hash(JSON.stringify(facts));
export const MARKER = /<!--\s*gel:privacy facts=([0-9a-f]{8})\s*-->/;

export function run({ files, read, cfg = {} }) {
  const c = cfg.privacy_page ?? cfg["privacy-page"] ?? {};
  if (c.skip || !isWorker(files) || hasSite(files)) return { pass: true, findings: [] };
  const wr = files.find((f) => /^wrangler\.(?:toml|jsonc?)$/.test(f));
  const page = files.find((f) => /^privacy\.md$/i.test(f)) ?? files.find((f) => /^docs\/privacy\.md$/i.test(f));
  if (page) {
    const m = MARKER.exec(read(page) ?? "");
    if (!m || m[1] === factsHash(collectFacts(files, read))) return { pass: true, findings: [] };
    return { pass: false, findings: [{ file: page, line: 1, message: "privacy-page: the generated privacy page is stale: the code's facts (tables, cookies, hosts) changed since it was written. Regenerate it (gel fix privacy-page)" }] };
  }
  if (code(files).some((f) => /['"`]\/privacy(?:[-_]policy)?\/?['"`]/.test(read(f) ?? ""))) return { pass: true, findings: [] };
  return { pass: false, findings: [{ file: wr, line: 1, message: "privacy-page: a Worker that serves pages from code has no privacy page (no PRIVACY.md, no docs/privacy.md, no /privacy route). Add PRIVACY.md; gel fix privacy-page writes it from what the code does" }] };
}
