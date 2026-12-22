// Serves a repo's PRIVACY.md at /privacy (ADR 0022): the file is turned into one static page in the Worker's assets folder, and the folder is
// declared in wrangler.toml when there is none. Static assets are answered by Cloudflare without running the Worker, so the page costs none of the
// 100,000 daily Worker requests. Pure: no I/O, `read(path)` returns text or null. Used by lib/batch/privacy-served.mjs and the privacy-page guard.
// A page GEL made carries `<!-- gel:privacy-page source=<hash> -->`; a page without it was written by a person and is never touched.
export const SERVED_MARKER = /<!--\s*gel:privacy-page source=([0-9a-f]{8})\s*-->/;
export const SHARED_TERMS = "https://flisk.si/terms/";
export const SHARED_NOTICE = "https://flisk.si/privacy/";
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

/** The page /privacy serves for this PRIVACY.md text. No script, no font, no outside request. */
export function privacyHtml(md) {
  const title = /^# (.+)$/m.exec(md)?.[1]?.trim() ?? "Privacy";
  return `<!doctype html>
<!-- gel:privacy-page source=${hash(md)} -->
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<style>
:root{color-scheme:light dark;--bg:#fff;--fg:#1a1a1a;--mute:#5c5c5c;--line:#d9d9d9;--link:#0b57d0}
@media (prefers-color-scheme:dark){:root{--bg:#111;--fg:#ececec;--mute:#a0a0a0;--line:#333;--link:#8ab4f8}}
body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main,footer{max-width:46rem;margin:0 auto;padding:1.5rem 16px}
h1,h2,h3{line-height:1.25}code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:.92em;background:rgba(127,127,127,.15);padding:0 .25em;border-radius:3px}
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

/** Where wrangler.toml serves static files from: { has, dir, workerFirst }. Only the TOML form is read; JSON/JSONC is { json: true }. */
export function assetsOf(wrangler) {
  const m = /^\[assets\]\s*\n([^[]*)/m.exec(wrangler);
  const inline = /^assets\s*=\s*\{([^}]*)\}/m.exec(wrangler);
  const body = m?.[1] ?? inline?.[1] ?? "";
  if (!m && !inline) return { has: false, dir: null, workerFirst: false };
  const dir = /\bdirectory\s*=\s*"([^"]+)"/.exec(body)?.[1]?.replace(/^\.\//, "").replace(/\/$/, "") ?? null;
  return { has: true, dir, workerFirst: /\brun_worker_first\s*=\s*(?!false)\S/.test(body) };
}

export const DEFAULT_DIR = "public";
const insertAssets = (toml) => {
  // top-level keys must stay above the first table, so the block goes before the first [table] (or at the end)
  const stanza = `# Static files (the privacy page) are answered by Cloudflare itself and do not count as Worker requests.\n[assets]\ndirectory = "./${DEFAULT_DIR}"\n\n`;
  const at = toml.search(/^\[/m);
  return at < 0 ? `${toml.trimEnd()}\n\n${stanza}`.trimEnd() + "\n" : `${toml.slice(0, at)}${stanza}${toml.slice(at)}`;
};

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
  const wfile = ["wrangler.toml", "wrangler.jsonc", "wrangler.json"].find((f) => read(f) != null);
  if (!wfile) return { skip: "no wrangler file: not a Worker" };
  const files = [], notes = [];
  let dir = DEFAULT_DIR;
  if (wfile !== "wrangler.toml") {
    if (!/"assets"\s*:\s*\{[^}]*"directory"\s*:\s*"([^"]+)"/.test(read(wfile))) return { skip: `${wfile} has no assets folder and GEL only edits wrangler.toml` };
    dir = /"assets"\s*:\s*\{[^}]*"directory"\s*:\s*"([^"]+)"/.exec(read(wfile))[1].replace(/^\.\//, "").replace(/\/$/, "");
  } else {
    const a = assetsOf(read(wfile));
    if (a.workerFirst) return { skip: "assets run_worker_first: the Worker answers /privacy itself" };
    if (a.has && !a.dir) return { skip: "assets block without a directory" };
    if (a.has) dir = a.dir;
    else { files.push({ path: wfile, content: insertAssets(read(wfile)) }); notes.push(`${wfile}: assets directory ./${DEFAULT_DIR}`); }
  }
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
