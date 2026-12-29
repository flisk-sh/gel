// No node imports here: this file also runs in a browser. `read(file)` returns file text or null.
// site-chrome (ADR 0030): every page of a Flisk site loads the shared Flisk bar (the header). A page with no bar that also has no
// footer of its own gets the shared footer.js with it, unless it is an app shell (an empty #root or #app). A page that must not have
// them says why in `gel:no-site-chrome <reason>`. The site-chrome batch producer adds the tags (lib/site-chrome.mjs). Whole tree.
import { isFliskSite } from "../shared-legal-pages/index.mjs";

export const name = "site-chrome";

export const BAR = "https://flisk.si/assets/bar.js";
export const FOOTER = "https://flisk.si/assets/footer.js";
export const OPT_OUT = "gel:no-site-chrome";
const SOURCE = /\.(?:html?|[cm]?[jt]s|[jt]sx)$/;
// not pages of a site: tests, samples, tools that build other people's pages, frames, mail, pictures, generated files
const SKIP = /(^|\/)(node_modules|tests?|__tests__|e2e|fixtures?|dist|build|vendor|\.wrangler|docs|guards|evals|examples?|templates?|spaces|scripts|bin|plugins|skills|emails?|mocks?|video|bench(marks)?|solutions|testers|social)\/|(^|\/)(og|embed|email)[^/]*$|\.(?:test|spec|generated|min)\.[a-z]+$/i;
export const DOCTYPE = /<!doctype html\b/gi;

// A page that sends the visitor on at once is not read by anybody, and often its policy lets no script run (flisk-sh/connectors#485).
// The refresh stands in the head: one further down belongs to something else.
const HEAD = 1000;
/** Does this page, from its doctype on, only forward? */
export const forwards = (page) => page.slice(0, HEAD).split(/<meta\b/i).slice(1).map((m) => m.split(">", 1)[0])
  .some((m) => /http-equiv=\\?["']?refresh\b/i.test(m) && /content=\\?["']?[01]\s*;/i.test(m));
/** The pages in a text, each from its doctype to the next. */
export const pagesIn = (text) => { const at = [...text.matchAll(DOCTYPE)].map((m) => m.index); return at.map((from, i) => text.slice(from, at[i + 1])); };

export const isPageSource = (file, text) => SOURCE.test(file) && !SKIP.test(file) && pagesIn(text).some((page) => !forwards(page)) && /<(title|meta|body)\b/i.test(text);
const appShell = (text) => /<div id=\\?["'](root|app)\\?["']>\s*<\/div>/.test(text);

/** What a page file lacks: ["bar"], ["bar", "footer"] or nothing. */
export function missing(text) {
  if (text.includes(OPT_OUT)) return [];
  if (/\/assets\/bar\.js|<flisk-bar\b/.test(text)) return [];
  return appShell(text) || /<footer\b|<flisk-footer\b|\/assets\/footer\.js/.test(text) ? ["bar"] : ["bar", "footer"];
}

export function run({ files, read }) {
  if (!isFliskSite(files, read)) return { pass: true, findings: [] };
  const findings = [];
  for (const file of files) {
    const text = SOURCE.test(file) && !SKIP.test(file) ? read(file) : null;
    if (text == null || !isPageSource(file, text)) continue;
    const lacks = missing(text);
    if (!lacks.length) continue;
    const at = text.slice(0, text.indexOf(pagesIn(text).find((page) => !forwards(page)))).split("\n").length;
    findings.push({ file, line: at, message: `site-chrome: this page has no Flisk ${lacks.join(" and no ")}: add ${lacks.map((l) => (l === "bar" ? BAR : FOOTER)).join(" and ")}, or write \`${OPT_OUT} <reason>\` in the file` });
  }
  return { pass: findings.length === 0, findings };
}
