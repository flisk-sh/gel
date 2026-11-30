// No node imports here: this file also runs in a browser. `read(file)` returns file text or null.
// legal-pages: a site that has a sign-up, a payment or analytics has no privacy policy or terms of service page.
// Applies when a site folder (public/, site/public/, site/, docs/, static/, or the repo root) has an index.html.
// A page counts when a file is named privacy / terms (or privacy-policy, terms-of-service, tos) as .html, .md or
// a folder with an index.html, or when index.html links to /privacy and /terms. Whole tree.
// Tune in docs/gel.json: "legal_pages": { "require": ["privacy"] } (default privacy and terms)
export const name = "legal-pages";

const ROOTS = ["public", "site/public", "site", "docs", "static", "."];
const KINDS = {
  privacy: { file: /(^|\/)privacy(?:[-_]policy)?(?:\.(?:html?|md|mdx)|\/index\.html?)$/i, link: /href\s*=\s*["'][^"']*\/?privacy(?:[-_]policy)?(?:\.html?|\/)?["'#?]/i, label: "privacy policy" },
  terms: { file: /(^|\/)(?:terms(?:[-_](?:of[-_](?:service|use)|and[-_]conditions))?|tos)(?:\.(?:html?|md|mdx)|\/index\.html?)$/i, link: /href\s*=\s*["'][^"']*\/?(?:terms(?:[-_](?:of[-_](?:service|use)|and[-_]conditions))?|tos)(?:\.html?|\/)?["'#?]/i, label: "terms of service" },
};

export function run({ files, read, cfg = {} }) {
  const root = ROOTS.find((r) => files.includes(r === "." ? "index.html" : `${r}/index.html`));
  if (root === undefined) return { pass: true, findings: [] };
  const index = root === "." ? "index.html" : `${root}/index.html`;
  const page = read(index) ?? "";
  const need = (cfg.legal_pages ?? cfg["legal-pages"] ?? {}).require ?? ["privacy", "terms"];
  const findings = [];
  for (const k of need) {
    const kind = KINDS[k];
    if (!kind) continue;
    if (files.some((f) => kind.file.test(f)) || kind.link.test(page)) continue;
    findings.push({ file: index, line: 1, message: `no ${kind.label} page (add /${k} and link it from the footer)` });
  }
  return { pass: findings.length === 0, findings };
}
