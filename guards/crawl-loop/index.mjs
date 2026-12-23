// No node imports here: this file also runs in a browser. `read(file)` returns file text or null.
// crawl-loop (ADR 0041): a Worker's page links to its own search with words taken from the page, for example a video page with
// "More like this" -> /?q=<the title>. That search lists more pages, each with the same link, so a crawler that follows links
// never runs out, and every step runs the Worker. robots.txt does not help: the scraper that walked videos.flisk.si on
// 2026-12-23 ignored it (28,758 Worker requests that day against 197 on a quiet one). A form button leads a person to the same
// address and gives a crawler nothing to follow.
// A finding per link, in a template string, whose address is this site's own, carries a search word (q, query, search, term,
// keyword) and is built per request: written in place (`href="/?q=${...}"`) or through a name defined with such an address
// (`href="${esc(searchPath(...))}"`). A link that is bounded on purpose says so on its line or the line above:
// `gel:crawl-loop-ok <reason>`. `gel fix crawl-loop` makes each one a form button (lib/fix-crawl-loop.mjs).
export const name = "crawl-loop";

export const OPT_OUT = "gel:crawl-loop-ok";
const WRANGLER = /(^|\/)wrangler\.(toml|jsonc?)$/;
const SOURCE = /\.(m?[jt]s|[jt]sx)$/;
const SKIP = /(?:(?:^|\/)(?:node_modules|dist|build|tests?|__tests__|e2e|fixtures?|\.wrangler|scripts|docs|guards|examples?|templates?)\/)|(?:\.(?:test|spec|generated|min)\.[a-z]+$)/;
// a search word in an address: ?q=, &query=, or the start of a piece that is joined into one (`q=${...}`)
const WORD = "(?:q|query|search|term|keyword)";
const SEARCH = new RegExp(`(?:[?&]|['"\`])${WORD}=`);
export const isSource = (f) => SOURCE.test(f) && !SKIP.test(f);

/** The end of `${ ... }` that opens at `at` (the index of `$`), or -1. Strings and nested templates inside it are skipped. */
function exprEnd(text, at) {
  let depth = 0;
  for (let i = at + 1; i < text.length; i++) {
    const c = text[i];
    if (c === "{") depth++;
    else if (c === "}") { if (--depth === 0) return i; }
    else if (c === "'" || c === '"') { const j = text.indexOf(c, i + 1); if (j < 0 || text.slice(i, j).includes("\n")) continue; i = j; }
    else if (c === "`") {
      for (i++; i < text.length && text[i] !== "`"; i++) {
        if (text[i] === "\\") i++;
        else if (text[i] === "$" && text[i + 1] === "{") { i = exprEnd(text, i); if (i < 0) return -1; }
      }
    }
  }
  return -1;
}

/** Every `<a ...>` open tag in `text`: { start, end (after `>`), attrs }. A `>` inside `${ ... }` does not end the tag. */
export function anchors(text) {
  const out = [];
  for (const m of text.matchAll(/<a(?=[\s\\])/g)) {
    let i = m.index + 2;
    for (; i < text.length; i++) {
      if (text[i] === "$" && text[i + 1] === "{") { i = exprEnd(text, i); if (i < 0) break; }
      else if (text[i] === ">" || text[i] === "<" || text[i] === "`") break;
    }
    if (i > 0 && text[i] === ">") out.push({ start: m.index, end: i + 1, attrs: text.slice(m.index + 2, i) });
  }
  return out;
}

/** The href of an open tag's attributes: { at, end (indexes in attrs, the whole `href="..."`), value }, or null. */
export function hrefOf(attrs) {
  const m = /(^|\s)href=(["'])/.exec(attrs);
  if (!m) return null;
  const from = m.index + m[0].length;
  for (let i = from; i < attrs.length; i++) {
    if (attrs[i] === "$" && attrs[i + 1] === "{") { i = exprEnd(attrs, i); if (i < 0) return null; }
    else if (attrs[i] === m[2]) return { at: m.index + m[1].length, end: i + 1, value: attrs.slice(from, i) };
  }
  return null;
}

/** `expr` without the calls that only wrap it: esc(encodeURIComponent(x)) -> x. */
function unwrap(expr) {
  let e = expr.trim();
  for (let m; (m = /^[\w$.]+\(([\s\S]*)\)$/.exec(e)) && splitArgs(m[1]).length === 1; ) e = m[1].trim();
  return e;
}
/** The arguments of a call, split at the commas that are not inside brackets or strings. */
function splitArgs(text) {
  const out = [];
  let depth = 0, from = 0, quote = "";
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quote) { if (c === "\\") i++; else if (c === quote) quote = ""; }
    else if (c === "'" || c === '"' || c === "`") quote = c;
    else if ("([{".includes(c)) depth++;
    else if (")]}".includes(c)) depth--;
    else if (c === "," && depth === 0) { out.push(text.slice(from, i)); from = i + 1; }
  }
  if (text.slice(from).trim()) out.push(text.slice(from));
  return out;
}
// The visitor's own search, or fixed words: a link that repeats them leads to one search, not to a new one per page.
const OWN = new RegExp(`^${WORD}$`);
const FIXED = /^(['"`])[^'"`$]*\1$/;
/** Is the search word `expr` taken from the page (a title, a tag), not the visitor's own search or a fixed word? */
export const fromPage = (expr) => { const e = unwrap(expr); return e !== "" && !OWN.test(e) && !FIXED.test(e); };

/** The search words of an address written in a template: the expression after each `q=` (or another search word). */
function wordsOf(address) {
  const out = [];
  for (const m of address.matchAll(new RegExp(`(?:^|[?&'"\`])${WORD}=\\$\\{`, "g"))) {
    const at = m.index + m[0].length - 2, end = exprEnd(address, at);
    if (end > 0) out.push(address.slice(at + 2, end));
  }
  return out;
}
// A piece of text that starts this site's own address: a quote, then `/` (not `//`) or `?`, and not glued onto a host (`base + '/?q='`).
const ownAddress = (body) => [...body.matchAll(/(['"`])(?:\/(?!\/)|\?)/g)].some((m) => !/\+\s*$/.test(body.slice(0, m.index)));
const sameSiteSearch = (body) => ownAddress(body) && SEARCH.test(body) && !/\bfetch\(/.test(body);

/**
 * Names defined with this site's search address. `values`: a name that IS such an address with a word from the page
 * (`const more = `/?q=${title}``). `fns`: a function that builds one from its arguments (`searchPath`).
 */
export function builders(text) {
  const values = new Set(), fns = new Set();
  const lines = text.split("\n");
  lines.forEach((line, n) => {
    const m = /^(\s*)(?:export\s+)?(?:(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(\(|[A-Za-z_$][\w$]*\s*=>|async\b|function\b)?|function\s+([A-Za-z_$][\w$]*))/.exec(line);
    if (!m) return;
    // the definition: its line, and the lines below that are indented deeper or only close it
    let body = line;
    for (let k = n + 1; k < lines.length && k < n + 60; k++) {
      const l = lines[k];
      const indent = /^\s*/.exec(l)[0].length;
      if (l.trim() && indent <= m[1].length && !/^[})\]]/.test(l.trim())) break;
      body += `\n${l}`;
      if (l.trim() && indent <= m[1].length) break;
    }
    if (!sameSiteSearch(body)) return;
    if (m[4] || m[3]) fns.add(m[4] ?? m[2]);
    else if (wordsOf(body).some(fromPage)) values.add(m[2]);
  });
  return { values, fns };
}

const named = (n) => new RegExp(`(^|[^\\w$.])${n.replace(/\\/g, "\\\\").replace(/\$/g, "\\$")}(?![\\w$.])`);
/** A call of a builder function whose search word comes from the page: the name, or null. */
function callFromPage(expr, fns) {
  for (const n of fns) {
    const m = new RegExp(`(^|[^\\w$.])${n.replace(/\\/g, "\\\\").replace(/\$/g, "\\$")}\\(`).exec(expr);
    if (!m) continue;
    const open = m.index + m[0].length - 1;
    let depth = 0, end = -1;
    for (let i = open; i < expr.length; i++) { if (expr[i] === "(") depth++; else if (expr[i] === ")" && --depth === 0) { end = i; break; } }
    if (end < 0) continue;
    const first = (splitArgs(expr.slice(open + 1, end))[0] ?? "").trim();
    if (first.startsWith("{")) {
      // an object of named parts: only a search word that is given a value of its own counts ({ q } and { ...f } repeat the visitor's)
      const own = new RegExp(`(?:^|[,{\\s])${WORD}\\s*:\\s*([^,}]+)`).exec(first.slice(1, first.lastIndexOf("}")));
      if (own && fromPage(own[1])) return n;
    } else if (first && fromPage(first)) return n;
  }
  return null;
}

/** Why the address of a link is a search for words from the page, or null. */
export function loopHref(value, { values = new Set(), fns = new Set() } = {}) {
  if (!value.includes("${")) return null;
  // written in place: this site's own address, with a search word from the page in its query
  if (/^(?:\/(?!\/)|\?)/.test(value)) return wordsOf(value).some(fromPage) ? value : null;
  if (!/^\$\{[\s\S]*\}$/.test(value) || exprEnd(value, 0) !== value.length - 1) return null;
  const expr = value.slice(2, -1);
  for (const n of values) if (named(n).test(expr) && !new RegExp(`${n.replace(/\\/g, "\\\\").replace(/\$/g, "\\$")}\\(`).test(expr)) return n;
  return callFromPage(expr, fns);
}

/** The links of one file: [{ start, end, attrs, href, line, why }]. `fns` are the builder functions of the whole repo. */
export function loops(text, fns = new Set()) {
  const lines = text.split("\n");
  const own = builders(text);
  const names = { values: own.values, fns: new Set([...fns, ...own.fns]) };
  const out = [];
  for (const a of anchors(text)) {
    const href = hrefOf(a.attrs);
    const why = href && loopHref(href.value, names);
    if (!why) continue;
    const line = text.slice(0, a.start).split("\n").length;
    if ((lines[line - 1] ?? "").includes(OPT_OUT) || (lines[line - 2] ?? "").includes(OPT_OUT)) continue;
    out.push({ ...a, href, line, why });
  }
  return out;
}

/** Every builder function in the repo's page sources (a page may import one from another file). */
export function repoBuilders(files, read) {
  const fns = new Set();
  for (const f of files) if (isSource(f)) for (const n of builders(read(f) ?? "").fns) fns.add(n);
  return fns;
}

export function run({ cfg = {}, files = [], read = () => null }) {
  if (cfg?.status === "archived" || !files.some((f) => WRANGLER.test(f) && /\bmain\b/.test(read(f) ?? ""))) return { pass: true, findings: [] };
  const names = repoBuilders(files, read);
  const findings = [];
  for (const f of files) {
    if (!isSource(f)) continue;
    const text = read(f) ?? "";
    if (!text.includes("<a")) continue;
    for (const l of loops(text, names))
      findings.push({ file: f, line: l.line, message: `crawl-loop: this page links to its own search with words taken from the page (${l.why.length > 60 ? `${l.why.slice(0, 57)}...` : l.why}). A crawler follows such links from result to result without end, and every step runs the Worker (videos.flisk.si, 2026-12-23). Make it a form button (\`gel fix crawl-loop\`), or write \`${OPT_OUT} <reason>\` on the line above` });
  }
  return { pass: findings.length === 0, findings };
}
