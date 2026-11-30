// No node imports here: this file also runs in a browser. `read(file)` returns file text or null.
// legal-pages: a site has no privacy policy page, no terms of service page, or no way to reach a person (an email link
// or a contact page).
// Applies when a site folder (public/, site/public/, site/, static/, or the repo root; docs/ is documentation, not a site) has an index.html.
// A page counts when a file is named privacy / terms / contact (or privacy-policy, terms-of-service, tos) as .html, .md or
// a folder with an index.html, or when index.html links to /privacy, /terms and /contact (or has a mailto: link).
// A Jekyll index.html is often a stub ({% include home.html %} or `layout:`), so its includes and layouts are read too,
// the same page the site serves. Whole tree.
// Tune in docs/gel.json: "legal_pages": { "require": ["privacy"] } (default privacy, terms and contact)
export const name = "legal-pages";

const ROOTS = ["public", "site/public", "site", "static", "."];
const KINDS = {
  privacy: { file: /(^|\/)privacy(?:[-_]policy)?(?:\.(?:html?|md|mdx)|\/index\.html?)$/i, link: /href\s*=\s*["'][^"']*\/?privacy(?:[-_]policy)?(?:\.html?|\/)?["'#?]/i, label: "privacy policy page", fix: "add /privacy and link it from the footer" },
  terms: { file: /(^|\/)(?:terms(?:[-_](?:of[-_](?:service|use)|and[-_]conditions))?|tos)(?:\.(?:html?|md|mdx)|\/index\.html?)$/i, link: /href\s*=\s*["'][^"']*\/?(?:terms(?:[-_](?:of[-_](?:service|use)|and[-_]conditions))?|tos)(?:\.html?|\/)?["'#?]/i, label: "terms of service page", fix: "add /terms and link it from the footer" },
  contact: { file: /(^|\/)contact(?:[-_]us)?(?:\.(?:html?|md|mdx)|\/index\.html?)$/i, link: /href\s*=\s*["'](?:mailto:[^"'@\s]+@[^"'\s]+|[^"']*\/?contact(?:[-_]us)?(?:\.html?|\/)?)["'#?]/i, label: "contact address", fix: "add a mailto: link or a /contact page to the footer" },
};

// The page as the site serves it: a Jekyll page's {% include x %} come from _includes/ and its `layout:` from _layouts/,
// next to the page. Plain HTML comes back as it is. Three levels deep covers a layout that includes a footer.
export function servedPage(page, read, files) {
  const text = read(page);
  if (text == null || !/^---\s*\r?\n/.test(text)) return text ?? "";
  const base = page.includes("/") ? page.slice(0, page.lastIndexOf("/") + 1) : "";
  const front = (t) => /^---\s*\r?\n([\s\S]*?)\r?\n---\s*(?:\r?\n|$)/.exec(t);
  const body = (t) => { const m = front(t); return m ? t.slice(m[0].length) : t; };
  const layoutOf = (t) => /^layout:\s*["']?([\w./-]+)["']?\s*$/m.exec(front(t)?.[1] ?? "")?.[1];
  const inline = (t, depth) => depth > 3 ? t : t.replace(/\{%-?\s*include\s+([\w./-]+)[^%]*-?%\}/g, (m, inc) => {
    const f = `${base}_includes/${inc}`;
    const s = files.includes(f) ? read(f) : null;
    return s == null ? m : inline(s, depth + 1);
  });
  let out = inline(body(text), 0);
  let layout = layoutOf(text);
  for (let i = 0; layout && i < 3; i++) {
    const f = [`${base}_layouts/${layout}.html`, `${base}_layouts/${layout}`].find((x) => files.includes(x));
    const lt = f ? read(f) : null;
    if (lt == null) break;
    out = inline(body(lt), 0).replace(/\{\{-?\s*content\s*-?\}\}/, () => out);
    layout = layoutOf(lt);
  }
  return out;
}

export function run({ files, read, cfg = {} }) {
  const root = ROOTS.find((r) => files.includes(r === "." ? "index.html" : `${r}/index.html`));
  if (root === undefined) return { pass: true, findings: [] };
  const index = root === "." ? "index.html" : `${root}/index.html`;
  const page = servedPage(index, read, files);
  const need = (cfg.legal_pages ?? cfg["legal-pages"] ?? {}).require ?? ["privacy", "terms", "contact"];
  const findings = [];
  for (const k of need) {
    const kind = KINDS[k];
    if (!kind) continue;
    if (files.some((f) => kind.file.test(f)) || kind.link.test(page)) continue;
    findings.push({ file: index, line: 1, message: `no ${kind.label} (${kind.fix})` });
  }
  return { pass: findings.length === 0, findings };
}
