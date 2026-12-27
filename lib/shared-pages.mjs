// Moves a Flisk site's privacy, terms, about and contact pages to the shared ones on flisk.si (ADR 0023). Pure: no I/O.
import { PAGES, shared, OWN_LINK, sources, isFliskSite } from "../house/flisk/shared-legal-pages/index.mjs";
import { servedDir, addAssetsBlock } from "./served-dir.mjs";

export const relink = (text) => text.replace(OWN_LINK, (m, head, page) => `${head}${shared(page)}`);
// a page GEL itself wrote: safe to delete
const GENERATED = /<!--\s*gel:privacy-page /;

/** The `_redirects` text with a line for each shared page that has none yet. A rule the repo already has wins. */
export function withRedirects(text) {
  const have = new Set(text.split("\n").map((l) => l.trim().split(/\s+/)[0]));
  const add = PAGES.flatMap((p) => [`/${p}`, `/${p}/`].filter((from) => !have.has(from)).map((from) => `${from} ${shared(p)} 301`));
  return add.length ? `${text && !text.endsWith("\n") ? `${text}\n` : text}${add.join("\n")}\n` : text;
}

/** One repo: { files: [{ path, content }], notes } or { skip }. content null deletes the file. */
export function planShared(read, list = []) {
  if (!isFliskSite(list, read)) return { skip: "not a Flisk site, or the site that holds the shared pages" };
  const files = [], notes = [];
  for (const f of sources(list)) {
    const text = read(f);
    if (text == null) continue;
    if (GENERATED.test(text) && /\/privacy\/index\.html$/.test(f)) { files.push({ path: f, content: null }); notes.push(`${f}: deleted, GEL wrote it`); continue; }
    const next = relink(text);
    if (next !== text) { files.push({ path: f, content: next }); notes.push(`${f}: links the shared pages`); }
  }
  const at = servedDir(read, list);
  if (at.dir == null) notes.push(`no redirect from the old addresses: ${at.why}`);
  else {
    const path = `${at.dir}/_redirects`, had = read(path) ?? "", text = withRedirects(had);
    if (text !== had) {
      if (at.addAssets) files.push({ path: "wrangler.toml", content: addAssetsBlock(read("wrangler.toml"), at.dir) });
      files.push({ path, content: text });
      notes.push(`${path}: /${PAGES.join(", /")} go to flisk.si`);
    }
  }
  return files.length ? { files, notes } : { skip: "already on the shared pages" };
}
