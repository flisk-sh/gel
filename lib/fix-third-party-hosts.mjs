// gel:no-site-chrome code that edits pages, not a page
// The fixer of the third-party-hosts guard (ADR 0022): serves what a page loads from another company's host from our own, and says why not where it cannot.
//   Google Fonts: the CSS is fetched from the same URL (so families, weights, styles and font-display stay what the page asked for), every font file in
//     it is downloaded, the licence of each family is fetched from github.com/google/fonts, and the page links <assets>/fonts/fonts-<hash>.css.
//   unpkg, cdnjs, jsDelivr scripts and styles with a pinned version: downloaded into <assets>/vendor/<name>-<version>/, with the licence.
//   Fontshare and other font hosts: left alone and reported. The Fontshare terms (ITF Free Font License 2.0) allow self-hosting on our own site but
//     forbid distribution through a repository and any change to the files; a public repo holding them is a distribution.
//   preconnect and dns-prefetch hints to hosts that are gone are removed, and the host leaves style-src, font-src, script-src and default-src
//     of any Content-Security-Policy in the repo ('self' stays or is added).
// Nothing is changed for a family or file whose licence is not one that allows redistribution: that font stays as it was, and is reported.
// The core is pure but for `get(url, { ua }) -> { status, bytes }` (Uint8Array), so tests run it with a fake. Hostile input is expected: every
// text is read to a limit, and a repo gets MAX_DOWNLOADS downloads.
import { refsOf } from "../guards/third-party-hosts/index.mjs";
import { servedDir, addAssetsBlock } from "./served-dir.mjs";

export const MAX_DOWNLOADS = 150, MAX_TEXT = 1_000_000;
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"; // Google serves woff2 to this
const SITE_ROOTS = ["public", "site/public", "site", "static", "docs", "."];
const SKIP = /(^|\/)(node_modules|vendor|dist|dist-worker|build|\.wrangler|tests?|__tests__|fixtures?|bench|out)\//;
const PAGE = /\.(?:html?|css|[cm]?[jt]sx?)$/i;
const OPEN_LICENCES = new Set(["MIT", "ISC", "BSD-2-Clause", "BSD-3-Clause", "Apache-2.0", "0BSD", "Unlicense", "OFL-1.1", "MPL-2.0", "UFL-1.0"]);
const FONTSHARE = "Fontshare's ITF Free Font License (2.0) allows self-hosting on our own site but forbids distributing the files through a repository or public server and any change to them, and most of our repos are public. Choose an open-source (OFL) font, or ask Indian Type Foundry for permission";
const dec = (b) => new TextDecoder().decode(b);
const hash = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, "0"); };
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");
const safePath = (p) => p.split("/").filter((x) => x && x !== "." && x !== ".." && /^[\w@.+-]+$/.test(x)).join("/");
const dirOf = (f) => (f.includes("/") ? f.slice(0, f.lastIndexOf("/")) : "");

// ---- where static files go, and how the page addresses them ----
// A Worker repo: its served folder, addressed from the host's root; an .html file outside that folder is not served from it and is left.
// A static site: the site folder around the file, addressed relative to the page, so a site under a path (GitHub Pages) still finds its files.
function assetsRoot(file, read, files) {
  if (files.some((f) => /^wrangler\.(?:toml|jsonc?)$/.test(f))) {
    const at = servedDir(read, files);
    if (at.dir != null && !at.addAssets && !at.vite && /\.html?$/i.test(file) && !file.startsWith(`${at.dir}/`)) return { dir: null, why: `this page is not in ${at.dir}/, the folder the Worker serves` };
    return at;
  }
  const r = SITE_ROOTS.find((x) => (x === "." ? files.includes("index.html") : file.startsWith(`${x}/`) && files.includes(`${x}/index.html`)));
  return r ? { dir: r === "." ? "" : r, relative: true } : { dir: null, why: "no site folder with an index.html around this file" };
}
const join = (...p) => p.filter(Boolean).join("/");
/** The address of `path` (inside the site folder `dir`) as written in the file `from`. */
const addressOf = (path, from, root) => {
  if (!root.relative) return `/${path}`;
  const inside = root.dir ? from.slice(root.dir.length + 1) : from;
  return `${"../".repeat(inside.split("/").length - 1)}${path}`;
};

// ---- Google Fonts ----
const GFONT = /^(?:https?:)?\/\/fonts\.googleapis\.com\/css2?\?/i;
async function googleFont(url, ctx) {
  const cssUrl = (url.startsWith("//") ? `https:${url}` : url).replace(/&amp;/g, "&");
  const css = await ctx.text(cssUrl, { ua: UA });
  if (css == null) return { why: `could not fetch ${cssUrl}` };
  const blocks = [...css.matchAll(/(?:\/\*\s*([\w -]{1,40}?)\s*\*\/\s*)?@font-face\s*\{([^}]{0,2000})\}/g)].slice(0, 200);
  if (!blocks.length) return { why: "the stylesheet has no @font-face rules" };
  const families = new Map(), files = [];
  let out = css;
  const used = new Set();
  for (const [whole, subset, body] of blocks) {
    const fam = /font-family:\s*['"]?([^;'"]+)['"]?/i.exec(body)?.[1]?.trim();
    const src = /url\((?:['"]?)(https:\/\/fonts\.gstatic\.com\/[^)'"\s]+)/i.exec(body)?.[1];
    if (!fam || !src) return { why: "an @font-face rule that GEL cannot read" };
    const style = /font-style:\s*(\w+)/i.exec(body)?.[1] ?? "normal";
    const weight = (/font-weight:\s*([\d ]+)/i.exec(body)?.[1] ?? "400").trim().replace(/\s+/g, "-");
    let name = `${slug(fam)}-${style}-${weight}-${slug(subset ?? "all") || "all"}`, n = 1;
    while (used.has(name)) name = `${name.replace(/-\d+$/, "")}-${++n}`;
    used.add(name);
    const bytes = await ctx.bytes(src);
    if (!bytes) return { why: `could not download ${src}` };
    families.set(fam, slug(fam));
    files.push({ rel: `${name}.woff2`, bytes });
    out = out.replace(src, `${name}.woff2`);
  }
  const licences = [];
  for (const [fam, s] of families) {
    const found = await licenceOfFamily(s, ctx);
    if (!found) return { why: `the licence of ${fam} is not one GEL can confirm (looked in github.com/google/fonts for OFL, Apache or UFL)` };
    licences.push({ rel: `licenses/${s}-${found.file}`, text: found.text });
  }
  const name = `fonts-${hash(cssUrl)}.css`;
  return { name, css: `/* Self-hosted copy of ${cssUrl.replace(/\*\//g, "")}. Licences: licenses/ next to this file. Made by gel fix third-party-hosts. */\n${out}`, files, licences, hosts: ["fonts.googleapis.com", "fonts.gstatic.com"] };
}
async function licenceOfFamily(s, ctx) {
  for (const [dir, file] of [["ofl", "OFL.txt"], ["apache", "LICENSE.txt"], ["ufl", "UFL.txt"]]) {
    const text = await ctx.text(`https://raw.githubusercontent.com/google/fonts/main/${dir}/${s}/${file}`);
    if (text && text.length > 200) return { file, text };
  }
  return null;
}

// ---- unpkg, cdnjs, jsDelivr ----
function packageOf(url) {
  const u = url.startsWith("//") ? `https:${url}` : url;
  let m = /^https:\/\/unpkg\.com\/((?:@[\w.-]+\/)?[\w.-]+)@(\d[\w.+-]*)\/([\w./@+-]+?)(?:[?#].*)?$/i.exec(u) ?? /^https:\/\/cdn\.jsdelivr\.net\/npm\/((?:@[\w.-]+\/)?[\w.-]+)@(\d[\w.+-]*)\/([\w./@+-]+?)(?:[?#].*)?$/i.exec(u);
  if (m) return { cdn: "npm", name: m[1], version: m[2], path: m[3], url: u };
  m = /^https:\/\/cdnjs\.cloudflare\.com\/ajax\/libs\/([\w.-]+)\/([\w.+-]+)\/([\w./+-]+?)(?:[?#].*)?$/i.exec(u);
  return m ? { cdn: "cdnjs", name: m[1], version: m[2], path: m[3], url: u } : null;
}
async function vendored(pkg, ctx) {
  const key = `${pkg.cdn}:${pkg.name}@${pkg.version}`;
  let spdx, licenceText = null;
  if (pkg.cdn === "npm") {
    const meta = await ctx.text(`https://unpkg.com/${pkg.name}@${pkg.version}/package.json`);
    try { const j = JSON.parse(meta ?? ""); spdx = typeof j.license === "string" ? j.license : j.license?.type; } catch { /* unread */ }
    for (const n of ["LICENSE", "LICENSE.md", "LICENSE.txt", "license"]) { licenceText = await ctx.text(`https://unpkg.com/${pkg.name}@${pkg.version}/${n}`); if (licenceText && licenceText.length > 100) break; licenceText = null; }
  } else {
    const meta = await ctx.text(`https://api.cdnjs.com/libraries/${pkg.name}?fields=license`);
    try { spdx = JSON.parse(meta ?? "").license; } catch { /* unread */ }
  }
  if (!spdx || !OPEN_LICENCES.has(String(spdx).trim())) return { why: `${key}: the licence is ${spdx ? `"${spdx}"` : "not readable"}, not one GEL knows allows redistribution` };
  const bytes = await ctx.bytes(pkg.url);
  if (!bytes) return { why: `could not download ${pkg.url}` };
  if (/\.css$/i.test(pkg.path) && /url\(\s*['"]?(?!data:|#|https?:|\/\/)/i.test(dec(bytes))) return { why: `${pkg.path} refers to other files (images, fonts): they would have to be downloaded too` };
  const dir = `vendor/${safePath(`${pkg.name.replace("/", "-")}-${pkg.version}`)}`;
  const file = safePath(pkg.path);
  if (!file) return { why: "an address GEL cannot place" };
  return { local: `${dir}/${file}`, files: [{ rel: `${dir}/${file}`, bytes }, { rel: `${dir}/LICENSE.txt`, text: licenceText ?? `${spdx}\nDeclared by ${pkg.cdn === "npm" ? "the package.json of" : "cdnjs for"} ${pkg.name}@${pkg.version}. Source: ${pkg.url}\n` }] };
}

// ---- Content-Security-Policy ----
const CSP_KEYS = /\b((?:default|script|style|font)-src(?:-elem)?)((?:\s+(?:\\?'[\w-]+\\?'|[^\s;"'`\\]+))*)/g;
/** Takes `hosts` out of the script, style, font and default sources of a CSP in this text; 'self' is added where a list would otherwise end up without it. */
export function cleanCsp(text, hosts) {
  if (!hosts.size || !/content-security-policy/i.test(text)) return text;
  const bare = (t) => t.replace(/^https?:\/\//, "").replace(/^\*\./, "").replace(/[:/].*$/, "").toLowerCase();
  return text.replace(CSP_KEYS, (whole, key, rest, at) => {
    const tokens = rest.trim().split(/\s+/).filter(Boolean);
    const kept = tokens.filter((t) => !hosts.has(bare(t)));
    if (kept.length === tokens.length) return whole;
    if (kept.some((t) => /'self'/.test(t))) return `${key} ${kept.join(" ")}`;
    // 'self' has to be written into the string the directive sits in: in a '...' string of code its quotes need a backslash
    const before = text.slice(text.lastIndexOf("\n", at) + 1, at).replace(/\\?'[\w+/=-]*\\?'/g, "");
    const inSingle = [...before.matchAll(/(?<!\\)["'`]/g)].pop()?.[0] === "'";
    return `${key} ${[inSingle ? "\\'self\\'" : "'self'", ...kept].join(" ")}`;
  });
}

/**
 * One repo. files: tracked paths, read(path) -> text|null, get(url, { ua }) -> { status, bytes } | null.
 * Returns { files: [{ path, content?, bytes? }], unresolved: [{ file, line, why }], notes: [] }.
 */
export async function planThirdPartyHosts({ files, read, get, own = [] }) {
  const out = new Map(), unresolved = [], notes = [];
  let downloads = 0;
  const cache = new Map();
  const fetched = async (url, opts) => {
    const k = `${url}|${opts?.ua ?? ""}`;
    if (!cache.has(k)) {
      if (downloads++ >= MAX_DOWNLOADS) cache.set(k, null);
      else { try { const r = await get(url, opts); cache.set(k, r && r.status === 200 && r.bytes?.length ? r.bytes : null); } catch { cache.set(k, null); } }
    }
    return cache.get(k);
  };
  const ctx = { bytes: (u) => fetched(u), text: async (u, o) => { const b = await fetched(u, o); return b ? dec(b).slice(0, MAX_TEXT) : null; } };
  const edits = new Map(); // file -> [{ start, end, text }]
  const gone = new Set(), kept = new Set();
  const addFile = (path, v) => { if (!out.has(path)) out.set(path, v); };
  const pages = files.filter((f) => PAGE.test(f) && !SKIP.test(f) && !/\.(?:test|spec)\./.test(f));
  const refsByFile = new Map();
  for (const f of pages) { const t = (read(f) ?? "").slice(0, MAX_TEXT); const r = refsOf(t, own); if (r.length) refsByFile.set(f, { t, refs: r }); }
  const done = new Map(); // url -> result, one download per address
  let wrangler = null;
  for (const [f, { refs }] of refsByFile) {
    const root = assetsRoot(f, read, files);
    for (const r of refs) {
      const fail = (why) => { unresolved.push({ file: f, line: r.line, why: `${r.host}: ${why}` }); kept.add(r.host); };
      if (r.kind === "connection hint") continue; // decided after the loads
      if (/fontshare\.com$/i.test(r.host)) { fail(FONTSHARE); continue; }
      const gf = GFONT.test(r.url);
      const pkg = !gf && packageOf(r.url);
      if (!gf && !pkg) { fail(r.kind === "font" ? "GEL does not know how to serve this font host" : "GEL does not serve scripts and styles from this host"); continue; }
      if (root.dir == null) { fail(root.why); continue; }
      if (r.tag?.includes('\\"')) { fail("the tag has escaped quotes in code"); continue; }
      const key = `${gf ? "g" : "p"}|${r.url}`;
      if (!done.has(key)) done.set(key, gf ? await googleFont(r.url, ctx) : await vendored(pkg, ctx));
      const res = done.get(key);
      if (res.why) { fail(res.why); continue; }
      const prefix = root.dir;
      if (gf) {
        addFile(join(prefix, "fonts", res.name), { content: res.css });
        for (const x of res.files) addFile(join(prefix, "fonts", x.rel), { bytes: x.bytes });
        for (const x of res.licences) addFile(join(prefix, "fonts", x.rel), { content: x.text });
        res.hosts.forEach((h) => gone.add(h));
      } else {
        for (const x of res.files) addFile(join(prefix, x.rel), x.bytes ? { bytes: x.bytes } : { content: x.text });
        gone.add(r.host);
      }
      if (root.addAssets) wrangler = root.dir;
      const local = addressOf(gf ? `fonts/${res.name}` : res.local, f, root);
      const list = edits.get(f) ?? [];
      if (r.tag) {
        const q = /href\s*=\s*'|src\s*=\s*'/i.test(r.tag) ? "'" : '"';
        const tagName = /^<script/i.test(r.tag) ? "script" : "link";
        const text = tagName === "script" ? r.tag.replace(r.url, local) : `<link rel=${q}stylesheet${q} href=${q}${local}${q}>`;
        list.push({ start: r.index, end: r.index + r.tag.length, text });
      } else if (r.start != null) list.push({ start: r.start, end: r.end, text: local });
      edits.set(f, list);
      notes.push(`${f}:${r.line} ${r.host} -> ${local}`);
    }
  }
  // connection hints: removed when every load from that host (or from the same company, for gstatic) is gone
  for (const [f, { refs }] of refsByFile) for (const r of refs) {
    if (r.kind !== "connection hint") continue;
    const family = /gstatic|googleapis/.test(r.host) ? ["fonts.googleapis.com", "fonts.gstatic.com"] : [r.host];
    if (!gone.has(r.host) || family.some((h) => kept.has(h))) continue;
    const t = refsByFile.get(f).t;
    const end = r.index + r.tag.length;
    const trail = /^[ \t]*\r?\n/.exec(t.slice(end))?.[0].length ?? 0;
    const lead = t.slice(0, r.index).match(/[ \t]*$/)?.[0].length ?? 0;
    const list = edits.get(f) ?? [];
    list.push({ start: r.index - (trail ? lead : 0), end: end + trail, text: "" });
    edits.set(f, list);
  }
  const changed = new Map();
  for (const [f, list] of edits) {
    let t = (read(f) ?? "").slice(0, MAX_TEXT);
    for (const e of list.sort((a, b) => b.start - a.start)) t = t.slice(0, e.start) + e.text + t.slice(e.end);
    changed.set(f, t);
  }
  // hosts that left the page leave the CSP too; a host still loaded somewhere stays
  const leaving = new Set([...gone].filter((h) => !kept.has(h)));
  if (leaving.has("fonts.googleapis.com")) leaving.add("fonts.gstatic.com");
  for (const f of files) {
    if (SKIP.test(f) || /\.(?:test|spec)\./.test(f) || /\.(?:woff2?|png|jpe?g|gif|ico|webp|pdf|lock)$/i.test(f)) continue;
    const t = changed.get(f) ?? (read(f) ?? "").slice(0, MAX_TEXT);
    if (!/content-security-policy/i.test(t)) continue;
    const next = cleanCsp(t, leaving);
    if (next !== t) changed.set(f, next);
  }
  for (const [f, t] of changed) if (t !== read(f)) out.set(f, { content: t });
  if (wrangler) out.set("wrangler.toml", { content: addAssetsBlock(read("wrangler.toml"), wrangler) });
  return { files: [...out].map(([path, v]) => ({ path, ...v })), unresolved, notes };
}
