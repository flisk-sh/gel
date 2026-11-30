// No node imports here: this file also runs in a browser. `read(file)` returns file text or null.
// site-files: a static site ships without the small files every site should serve: robots.txt, a sitemap
// (sitemap.xml, or a Sitemap: line in robots.txt), llms.txt, a favicon (a file, or <link rel="icon">) and a 404 page.
// Applies when a site folder (public/, site/public/, site/, static/, or the repo root; docs/ is documentation, not a site) has an index.html.
// A site generated at build time (Next, Astro, Hugo) is not seen here: only committed files count.
// Tune in docs/gel.json: "site_files": { "skip": ["llms.txt", "404"] }
export const name = "site-files";

const ROOTS = ["public", "site/public", "site", "static", "."];

export function siteRoot(files) {
  return ROOTS.find((r) => files.includes(r === "." ? "index.html" : `${r}/index.html`));
}

export function run({ files, read, cfg = {} }) {
  const root = siteRoot(files);
  if (root === undefined) return { pass: true, findings: [] };
  const skip = new Set((cfg.site_files ?? cfg["site-files"] ?? {}).skip ?? []);
  const p = (f) => (root === "." ? f : `${root}/${f}`);
  const has = (f) => files.includes(p(f));
  const index = p("index.html");
  const findings = [];
  const at = (key, message) => { if (!skip.has(key)) findings.push({ file: index, line: 1, message }); };

  if (!has("robots.txt")) at("robots.txt", `no ${p("robots.txt")} (crawlers get no rules and no sitemap pointer)`);
  const robots = has("robots.txt") ? read(p("robots.txt")) ?? "" : "";
  const sitemap = files.some((f) => new RegExp(`^${root === "." ? "" : root.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "/"}[^/]*sitemap[^/]*\\.xml(\\.gz)?$`, "i").test(f)) || /^\s*sitemap\s*:/im.test(robots);
  if (!sitemap) at("sitemap", `no sitemap: add ${p("sitemap.xml")} or a "Sitemap:" line in robots.txt`);
  if (!has("llms.txt")) at("llms.txt", `no ${p("llms.txt")} (AI assistants get no summary of the site; see llmstxt.org)`);

  const page = read(index) ?? "";
  const iconLink = /<link\b[^>]*\brel\s*=\s*["'][^"']*\b(?:shortcut\s+)?icon\b[^"']*["']/i.test(page);
  if (!iconLink && !["favicon.ico", "favicon.png", "favicon.svg"].some(has)) at("favicon", `no favicon: add ${p("favicon.ico")} or <link rel="icon"> to ${index}`);
  if (!has("404.html") && !files.includes(p("404/index.html"))) at("404", `no ${p("404.html")} (a missing page shows the host's default error)`);
  return { pass: findings.length === 0, findings };
}
