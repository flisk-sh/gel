// No node imports here: this file also runs in a browser. `read(file)` returns file text or null.
// seo-meta: a static page is missing what search engines and link previews need. For each full HTML page in the
// site folder (public/, site/public/, site/, static/ or the repo root; docs/ is documentation, not a site), it needs a non-empty <title>, a meta
// description, <html lang>, a viewport, a canonical link, og:title, og:description, og:image and twitter:card.
// Privacy and terms pages need only the first four. A page with `noindex`, a 404 page and an HTML fragment (no <html>) are skipped. Whole tree.
// Tune in docs/gel.json: "seo_meta": { "skip": ["docs/internal/**"], "optional": ["canonical", "twitter:card"] }
export const name = "seo-meta";

const ROOTS = ["public", "site/public", "site", "static", "."];
const MAX_DEPTH = 4;

const attr = (tag, a) => { const m = tag.match(new RegExp(`\\b${a}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, "i")); return m ? (m[2] ?? m[3] ?? m[4] ?? "") : null; };
const tags = (html, t) => html.match(new RegExp(`<${t}\\b[^>]*>`, "gi")) ?? [];
const globToRe = (g) => new RegExp("^" + g.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*\*\/?/g, "@@DEEP@@").replace(/\*/g, "[^/]*").replace(/@@DEEP@@/g, ".*") + "$");

export const REQUIRED = ["title", "description", "lang", "viewport", "canonical", "og:title", "og:description", "og:image", "twitter:card"];

export function missing(html) {
  const out = [];
  const title = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  if (!title || !title[1].trim()) out.push("title");
  const metas = tags(html, "meta");
  const meta = (key, v) => metas.some((t) => (attr(t, key) ?? "").toLowerCase() === v && (attr(t, "content") ?? "").trim() !== "");
  if (!meta("name", "description")) out.push("description");
  const htmlTag = tags(html, "html")[0] ?? "";
  if (!(attr(htmlTag, "lang") ?? "").trim()) out.push("lang");
  if (!metas.some((t) => (attr(t, "name") ?? "").toLowerCase() === "viewport")) out.push("viewport");
  if (!tags(html, "link").some((t) => (attr(t, "rel") ?? "").toLowerCase().split(/\s+/).includes("canonical") && (attr(t, "href") ?? "").trim())) out.push("canonical");
  for (const p of ["og:title", "og:description", "og:image"]) if (!meta("property", p) && !meta("name", p)) out.push(p);
  if (!meta("name", "twitter:card") && !meta("property", "twitter:card")) out.push("twitter:card");
  return out;
}

export function run({ files, read, cfg = {} }) {
  const c = cfg.seo_meta ?? cfg["seo-meta"] ?? {};
  const skip = (c.skip ?? []).map((g) => globToRe(String(g)));
  const optional = new Set(c.optional ?? []);
  const html = files.filter((f) => /\.html?$/i.test(f) && !/(^|\/)(node_modules|dist|build|\.next|out|vendor)\//.test(f));
  const root = ROOTS.find((r) => html.some((f) => (r === "." ? !f.includes("/") : f.startsWith(r + "/") && f.slice(r.length + 1).split("/").length <= MAX_DEPTH)));
  if (root === undefined) return { pass: true, findings: [] };

  const findings = [];
  for (const f of html) {
    const rel = root === "." ? f : f.startsWith(root + "/") ? f.slice(root.length + 1) : null;
    if (rel === null || rel.split("/").length > MAX_DEPTH || /(^|\/)(404|500|50x|error)\.html?$/i.test(f) || /(^|\/)(design|designs|brand|mockups?|prototypes?|examples?|templates?|fixtures?|storybook)\//i.test(f) || /(^|\/)brand[-_]/i.test(f) || skip.some((re) => re.test(f))) continue;
    const text = read(f);
    if (text === null || !/<html\b/i.test(text)) continue;
    if (metaNoindex(text)) continue;
    const legal = /(^|\/)(privacy|terms|tos|legal|cookies?)([-_/.]|$)/i.test(rel); // legal pages are not shared as link previews
    const m = missing(text).filter((k) => !optional.has(k) && !(legal && /^(canonical|og:|twitter:)/.test(k)));
    if (m.length) findings.push({ file: f, line: 1, message: `missing ${m.join(", ")}` });
  }
  return { pass: findings.length === 0, findings };
}

function metaNoindex(html) {
  return tags(html, "meta").some((t) => (attr(t, "name") ?? "").toLowerCase() === "robots" && /noindex/i.test(attr(t, "content") ?? ""));
}
