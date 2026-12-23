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

export const isPageSource = (file, text) => SOURCE.test(file) && !SKIP.test(file) && new RegExp(DOCTYPE.source, "i").test(text) && /<(title|meta|body)\b/i.test(text);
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
    const at = text.slice(0, text.search(new RegExp(DOCTYPE.source, "i"))).split("\n").length;
    findings.push({ file, line: at, message: `site-chrome: this page has no Flisk ${lacks.join(" and no ")}: add ${lacks.map((l) => (l === "bar" ? BAR : FOOTER)).join(" and ")}, or write \`${OPT_OUT} <reason>\` in the file` });
  }
  return { pass: findings.length === 0, findings };
}
