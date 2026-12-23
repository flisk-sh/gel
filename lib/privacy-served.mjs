// Serves a repo's PRIVACY.md at /privacy (ADR 0022): the file is turned into one static page in the Worker's assets folder, and the folder is
// declared in wrangler.toml when there is none. Static assets are answered by Cloudflare without running the Worker, so the page costs none of the
// 100,000 daily Worker requests. Pure: no I/O, `read(path)` returns text or null. Used by lib/batch/privacy-served.mjs and the privacy-page guard.
// A page GEL made carries `<!-- gel:privacy-page source=<hash> -->`; a page without it was written by a person and is never touched.
export const SERVED_MARKER = /<!--\s*gel:privacy-page source=([0-9a-f]{8})\s*-->/;
export const SHARED_TERMS = "https://flisk.si/terms/";
export const SHARED_NOTICE = "https://flisk.si/privacy/";
import { servedDir, assetsOf, addAssetsBlock } from "./served-dir.mjs";
export { assetsOf };

const FOOTER_LINKS = `<a href="/privacy">Privacy</a> · <a href="${SHARED_TERMS}">Terms</a>`;
const MAX_MD = 200_000;

const hash = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, "0"); };
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// Inline markdown on text that is already escaped: `code`, **bold**, [text](http(s)/mailto/relative url), a bare https URL.
function inline(t) {
  const codes = [];
  let s = t.replace(/`([^`\n]{1,300})`/g, (_, c) => { codes.push(c); return `\uE000${codes.length - 1}\uE000`; });
  s = s.replace(/\*\*([^*\n]{1,300})\*\*/g, "<strong>$1</strong>");
  s = s.replace(/\[([^\]\n]{1,200})\]\(((?:https?:\/\/|mailto:|\/|#)[^)\s]{0,500})\)/g, '<a href="$2">$1</a>');
  s = s.replace(/(^|[\s(>])(https:\/\/[^\s<)]{1,300})/g, (m, a, u) => { let end = u.length; while (end > 0 && ".,;:!?".includes(u[end - 1])) end--; const url = u.slice(0, end), tail = u.slice(end); return `${a}<a href="${url}">${url}</a>${tail}`; });
  return s.replace(/\uE000(\d+)\uE000/g, (_, i) => `<code>${codes[Number(i)]}</code>`);
}

/** The markdown as HTML: headings, paragraphs, lists, tables, inline code, bold, links. Raw HTML in the source is shown as text. */
export function mdToHtml(md) {
  const out = [];
  let src = md.slice(0, MAX_MD);
  let prev;
  do {
    prev = src;
    src = src.replace(/<!--[\s\S]*?-->/g, "");
  } while (src !== prev);
  const lines = src.split(/\r?\n/);
  let para = [], list = null, table = null;
  const flush = () => {
    if (para.length) out.push(`<p>${inline(esc(para.join(" ")))}</p>`);
    if (list) out.push(`<${list.tag}>${list.items.map((i) => `<li>${inline(esc(i))}</li>`).join("")}</${list.tag}>`);
    if (table) {
      const [head, ...rows] = table;
      out.push(`<table><thead><tr>${head.map((c) => `<th>${inline(esc(c))}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${inline(esc(c))}</td>`).join("")}</tr>`).join("")}</tbody></table>`);
    }
    para = []; list = null; table = null;
  };
  const cells = (l) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
  for (const line of lines) {
    let m;
    if (!line.trim()) { flush(); continue; }
    if ((m = /^(#{1,4}) (.+)$/.exec(line))) { flush(); const level = m[1].length, text = m[2].trim().replace(/[ #]+$/, ""); out.push(`<h${level}>${inline(esc(text))}</h${level}>`); continue; }
    if (/^\s*\|/.test(line)) {
      if (!table) { flush(); table = []; }
      if (!/^[\s:|-]+$/.test(line)) table.push(cells(line));
      continue;
    }
    if ((m = /^\s*(?:[-*]|(\d+)[.)])\s(.+)$/.exec(line))) {
      const tag = m[1] ? "ol" : "ul";
      if (list && list.tag !== tag) flush();
      if (!list) { flush(); list = { tag, items: [] }; }
      list.items.push(m[2].trim());
      continue;
    }
    if (list && /^\s+\S/.test(line)) { list.items[list.items.length - 1] += ` ${line.trim()}`; continue; }
    if (list || table) flush();
    para.push(line.trim());
  }
  flush();
  return out.join("\n");
}

/** The page /privacy serves for this PRIVACY.md text. No script. It asks outside only for Flisk Sans, and only when the text says so. */
export function privacyHtml(md) {
  const title = /^# (.+)$/m.exec(md)?.[1]?.trim() ?? "Privacy";
  const sans = md.includes("Flisk Sans, loads from GitHub");
  return `<!doctype html>
<!-- gel:privacy-page source=${hash(md)} -->
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="What this site stores, which services it uses and how to ask for removal.">
${sans ? `<link rel="stylesheet" href="https://flisk.si/assets/fonts/flisk-sans.css?v=1">\n` : ""}<style>
:root{color-scheme:light dark;--bg:#fff;--fg:#1a1a1a;--mute:#5c5c5c;--line:#d9d9d9;--link:#0b57d0}
@media (prefers-color-scheme:dark){:root{--bg:#111;--fg:#ececec;--mute:#a0a0a0;--line:#333;--link:#8ab4f8}}
body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.6 ${sans ? '"Flisk Sans",' : ""}system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main,footer{max-width:46rem;margin:0 auto;padding:1.5rem 16px}
h1,h2,h3{line-height:1.25${sans ? ";font-weight:450;letter-spacing:-.016em" : ""}}code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:.92em;background:rgba(127,127,127,.15);padding:0 .25em;border-radius:3px}
a{color:var(--link)}table{border-collapse:collapse;width:100%;display:block;overflow-x:auto}th,td{border:1px solid var(--line);padding:.4rem .6rem;text-align:left}
footer{border-top:1px solid var(--line);color:var(--mute);font-size:.9rem}
</style>
</head>
<body>
<main>
${mdToHtml(md)}
<p>The same notice for every Flisk product, and the terms: <a href="${SHARED_NOTICE}">flisk.si/privacy</a>, <a href="${SHARED_TERMS}">flisk.si/terms</a>.</p>
</main>
<footer>${FOOTER_LINKS}</footer>
</body>
</html>
`;
}

/** Adds the footer links to one file's text when it has exactly one `</footer>` and the insert is safe there. Returns the new text or null. */
export function withFooterLinks(text, { html }) {
  if (/href\s*=\s*["']\/privacy["']/.test(text)) return null;
  const at = [...text.matchAll(/<\/footer>/g)];
  if (at.length !== 1) return null;
  const i = at[0].index;
  // inside JS the links are only safe in a template literal (a backtick on the same line); in an HTML file anywhere
  const line = text.slice(text.lastIndexOf("\n", i) + 1, text.indexOf("\n", i) < 0 ? text.length : text.indexOf("\n", i));
  if (!html && !line.includes("`") && !text.slice(0, i).split("\n").slice(-30).some((l) => l.includes("`"))) return null;
  return `${text.slice(0, i)}<p>${FOOTER_LINKS}</p>${text.slice(i)}`;
}

/**
 * One repo: { files: [{ path, content }], notes } or { skip }. read(path) -> text|null, list: tracked files.
 * Writes <assets dir>/privacy/index.html from PRIVACY.md, declares the assets folder when there is none, and links the page from a footer
 * that is safe to edit. A page a person wrote, a Worker that runs first for every request, and a JSON wrangler file are left alone.
 */
export function planServe(read, list = [], { footer = true } = {}) {
  const md = read("PRIVACY.md");
  if (md == null) return { skip: "no PRIVACY.md" };
  // A page GEL wrote before ADR 0021 says "Not found in the code." where it simply did not look. Publishing that would be a false claim,
  // so it waits for the privacy-page fixer to write it again.
  if (/<!--\s*gel:privacy facts=/.test(md) && md.includes("Not found in the code.")) return { skip: "PRIVACY.md has the old wording: the privacy-page fixer writes it again first" };
  const at = servedDir(read, list);
  if (at.dir == null) return { skip: at.why };
  const files = [], notes = [], dir = at.dir;
  if (at.addAssets) { files.push({ path: "wrangler.toml", content: addAssetsBlock(read("wrangler.toml"), dir) }); notes.push(`wrangler.toml: assets directory ./${dir}`); }
  const path = `${dir}/privacy/index.html`;
  const had = read(path);
  if (had != null && !SERVED_MARKER.test(had)) return { skip: `${path} was written by a person` };
  const page = privacyHtml(md);
  if (had !== page) { files.push({ path, content: page }); notes.push(`${path}${had == null ? " (new)" : " (PRIVACY.md changed)"}`); }
  // the footer link: only an html file in the assets folder, or code whose footer sits in a template literal
  const candidates = list.filter((f) => /\.(?:html?|[cm]?[jt]s)$/.test(f) && !/(^|\/)(node_modules|tests?|test|dist|dist-worker|\.wrangler)\//.test(f) && !/\.(?:test|spec)\./.test(f) && f !== path);
  const withFooter = candidates.filter((f) => /<\/footer>/.test(read(f) ?? ""));
  if (!footer) { /* the caller only writes the page */ }
  else if (withFooter.length === 1) {
    const f = withFooter[0], next = withFooterLinks(read(f), { html: /\.html?$/.test(f) });
    if (next) { files.push({ path: f, content: next }); notes.push(`${f}: footer links`); } else if (!/href\s*=\s*["']\/privacy["']/.test(read(f))) notes.push(`${f}: footer not linked, edit it by hand`);
  } else if (!withFooter.length) notes.push("no footer found: link /privacy from the page footer by hand");
  else notes.push(`${withFooter.length} files have a footer: link /privacy by hand`);
  if (!files.length) return { skip: "already served and linked" };
  return { files, notes };
}
