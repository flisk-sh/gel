export const name = "html-a11y-basics";
// Accessibility basics on HTML pages (landing pages, worker templates, static docs):
// Fails if a page has no <main> landmark (or role="main"), or no early skip-to-content
// link: the first link in <body> must jump to #main, #content, or another id on the page.
// A Jekyll page (front matter, {% include %}, `layout:`) is read as the site serves it.
// Tune in docs/gel.json: "html_a11y": { "pages": [...] }
const PAGES = ["index.html", "public/index.html", "docs/index.html", "site/index.html"];

export function checkHtmlA11y(html, at) {
  // Strip comments, script, style
  const cleaned = html
    .replace(/<!--[\s\S]*?--!?>/gi, " ")
    .replace(/<script[\s\S]*?<\/script\b[^>]*>/gi, " ")
    .replace(/<style[\s\S]*?<\/style\b[^>]*>/gi, " ");

  // 1. Check <main> landmark or role="main"
  const hasMainTag = /<main\b[^>]*>/i.test(cleaned);
  const hasMainRole = /<[a-z0-9_-]+\b[^>]*\brole\s*=\s*["']?main\b["']?[^>]*>/i.test(cleaned);

  if (!hasMainTag && !hasMainRole) {
    at("no <main> landmark: wrap main page content in a <main> element or role=\"main\"");
  }

  // 2. Check skip-to-content link
  // Must be an early link in <body> targeting #main or #content
  const bodyMatch = /<body\b[^>]*>([\s\S]*?)<\/body>/i.exec(cleaned);
  const bodyContent = bodyMatch ? bodyMatch[1] : cleaned;

  // Extract all <a> tags with href
  const linkRegex = /<a\b([^>]*)>/gi;
  let hasSkipLink = false;
  let match;

  while ((match = linkRegex.exec(bodyContent)) !== null) {
    const attrs = match[1];
    const hrefMatch = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attrs);
    if (hrefMatch) {
      const href = (hrefMatch[1] ?? hrefMatch[2] ?? hrefMatch[3] ?? "").trim();
      const id = /^#([\w-]+)$/.exec(href)?.[1];
      if (/^#(?:main|content)\b/i.test(href) || (id && new RegExp(`\\bid\\s*=\\s*["']?${id}["'\\s>]`, "i").test(cleaned))) {
        hasSkipLink = true;
      }
      break;
    }
  }

  if (!hasSkipLink) {
    at("no skip-to-content link: add an early link in <body> to #main, #content or the id of the main content");
  }
}

// The page as the site serves it: a Jekyll page's {% include x %} come from _includes/ and its `layout:` from _layouts/,
// next to the page. Plain HTML comes back as it is. Three levels deep covers a layout that includes a footer.
function servedPage(page, read, files) {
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

export function run({ root, files, cfg, read }) {
  const c = cfg?.html_a11y ?? {};
  const pages = (c.pages ?? PAGES).filter((p) => (files ?? []).includes(p));
  const findings = [];

  for (const f of pages) {
    const html = read ? servedPage(f, read, files ?? []) : null;
    if (!html) continue;
    checkHtmlA11y(html, (message) => {
      findings.push({ file: f, line: 1, message: `html-a11y-basics: ${message}` });
    });
  }

  return { pass: findings.length === 0, findings };
}
