// No node imports here: this file also runs in a browser. `read(file)` returns file text or null.
// shared-legal-pages (ADR 0023): a Flisk site keeps no privacy, terms, about or contact page of its own and links the shared ones on
// flisk.si. A site is a Flisk site when it loads the shared bar, footer, stylesheet or analytics. flisk-sh/flisk.si, which holds the
// shared pages, is left alone. Reports (ADR 0001); the shared-pages batch producer makes the change. Whole tree.
export const name = "shared-legal-pages";

export const PAGES = ["privacy", "terms", "about", "contact"];
export const shared = (p) => `https://flisk.si/${p}/`;
const SOURCE = /\.(?:html?|[cm]?[jt]s|[jt]sx)$/;
const SKIP = /(^|\/)(node_modules|tests?|__tests__|fixtures?|dist|build|vendor|\.wrangler|docs|guards)\/|\.(?:test|spec)\.[a-z]+$|\.min\.js$/;
const FLISK = /https:\/\/(?:flisk\.si\/assets\/|flisk\.sh\/a\.js)/;
// a link to the site's own page: href="https://flisk.si/privacy/", href='https://flisk.si/terms/', href="https://flisk.si/about/#team"
export const OWN_LINK = /(\bhref\s*[=:]\s*\\?["'`])(?:\.?\/)?(privacy|terms|about|contact)(?:\/(?:index\.html)?|\.html)?(?=\\?["'`#?])/g;
const OWN_PAGE = /(^|\/)(?:public|site|static)\/(?:privacy|terms|about|contact)(?:\/index)?\.(?:html?|md)$/i;

export const sources = (files) => files.filter((f) => SOURCE.test(f) && !SKIP.test(f));

export function isFliskSite(files, read) {
  if ((read("CNAME") ?? "").trim() === "flisk.si") return false;
  return sources(files).some((f) => FLISK.test(read(f) ?? ""));
}

export function hitsFor(file, text) {
  const out = [];
  text.split("\n").forEach((line, i) => {
    for (const m of line.matchAll(OWN_LINK)) out.push({ file, line: i + 1, message: `shared-legal-pages: this links the site's own /${m[2]} page: link ${shared(m[2])}` });
  });
  return out;
}

export function run({ files, read }) {
  if (!isFliskSite(files, read)) return { pass: true, findings: [] };
  const findings = [];
  for (const f of files) if (OWN_PAGE.test(f) && !SKIP.test(f)) findings.push({ file: f, line: 1, message: "shared-legal-pages: the site keeps its own copy of a shared page: delete it and redirect to flisk.si" });
  for (const f of sources(files)) findings.push(...hitsFor(f, read(f) ?? ""));
  return { pass: findings.length === 0, findings };
}
