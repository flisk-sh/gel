// One kind of page has one address (docs/adr/0131). The glossary's table "Page addresses" says which; GEL moves a route to it by rule: the route
// takes the new address beside the old one, and the site's own links use the new one. All of one address in a repository, or none of it: a list of
// routes, a config file or another service may hold it in a way no rule reads. No node imports: the guard uses it, and guards run in a browser.

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Pure: the table as [{ from, to }]. An old address with a note after it means something else on some site, so a person moves that one. An
 * address named inside a note is not an old address, and an address that is the one to use for another kind of page is a page of its own.
 */
export function parseAddresses(text) {
  const out = [], uses = [];
  let inside = false, cols = null;
  for (const line of String(text ?? "").split(/\r?\n/)) {
    if (/^#{1,6}\s/.test(line)) { inside = /^#{1,6}\s+page addresses\b/i.test(line); cols = null; continue; }
    if (!inside || !line.startsWith("|")) continue;
    const cells = line.split("|").slice(1, -1).map((c) => c.trim());
    if (!cols) { cols = { use: cells.findIndex((c) => /^address to use$/i.test(c)), old: cells.findIndex((c) => /^old addresses$/i.test(c)) }; continue; }
    const to = /^`(\/[\w/-]*)`$/.exec(cells[cols.use] ?? "")?.[1];
    if (!to) continue;
    uses.push(to);
    // first the addresses with a note, note and all, then any note that is left
    const old = (cells[cols.old] ?? "").replace(/`[^`]*` ?\([^)]*\)/g, "").replace(/\([^)]*\)/g, "");
    for (const m of old.matchAll(/`(\/[\w/-]+)`/g)) out.push({ from: m[1], to });
  }
  const used = new Set(uses);
  return out.filter((a) => !used.has(a.from));
}

const COMMENT = /^\s*(?:\/\/|\/?\*)/;
const inComment = (text, at) => COMMENT.test(text.slice(text.lastIndexOf("\n", at) + 1, at));
// `path === "/logout"`, `url.pathname !== '/logout'`: the route of the site itself
const route = (address) => new RegExp(String.raw`(?<![\w$.])((?:[\w$]+\.)*(?:path|pathname|p))\s*([!=]==?)\s*(["'\x60])${esc(address)}\3`, "g");
const literal = (address) => new RegExp(String.raw`(["'\x60])${esc(address)}(?=\1|[?#])`, "g");
// what stands before an address that is a link of the site's own
// (matched on the text with its end trimmed, so that no two runs of spaces can share the work)
const LINK = /(?:\b(?:href|action)\s*[=:](?:\s*\{)?|\b(?:location|Location|signOut|switchTo|signIn|to)\s*:|\blocation(?:\.href)?\s*=|\b(?:redirect|fetch|assign|replace)\(|\bhref=\\)$/;

/**
 * Pure: a form posts to the address, and the router only looks for it under a path the new address is not under, as in
 * `if (path.startsWith("/console/"))`. That is where a section's forms post, not a page a person opens: at the new address
 * the route would not be reached.
 */
function formOfASection(texts, from, to) {
  const posted = new RegExp(String.raw`<form\b(?=[^>]*\bmethod=\\?["']post\b)[^>]*\baction=\\?["']${esc(from)}\\?["'?#]`, "i");
  const gate = /\b(?:path|pathname|p)\.startsWith\(\s*(["'`])(\/[\w/-]+)\1\s*\)/g;
  return texts.some((t) => posted.test(t)) && texts.some((t) => [...t.matchAll(gate)].some((m) => from.startsWith(m[2]) && !to.startsWith(m[2])));
}

/**
 * Pure: what to change for each old address, from the sources (Map of file to text) and the configs (Map). Returns
 * [{ from, to, places: [{ file, at, end, line, was, next }], stuck: [{ file, line }] }]. Only an address the repository routes itself.
 */
export function addressPlan(addresses, sources, configs = new Map()) {
  const out = [];
  for (const { from, to } of addresses) {
    const texts = [...sources.values()];
    const serves = (a) => texts.some((t) => [...t.matchAll(route(a))].some((m) => !inComment(t, m.index)));
    const already = serves(to);
    if ((!serves(from) && !already) || formOfASection(texts, from, to)) continue;
    const places = [], stuck = [];
    for (const [file, text] of sources) {
      const taken = new Set();
      const line = (at) => text.slice(0, at).split("\n").length;
      for (const m of text.matchAll(route(from))) {
        const quoteAt = m.index + m[0].length - from.length - 2;
        taken.add(quoteAt);
        if (inComment(text, m.index) || already) continue;
        const [whole, x, op, q] = m, not = op.startsWith("!");
        places.push({ file, at: m.index, end: m.index + whole.length, line: line(m.index), was: whole, next: `(${x} ${op} ${q}${to}${q} ${not ? "&&" : "||"} ${whole})` });
      }
      for (const m of text.matchAll(literal(from))) {
        if (taken.has(m.index) || inComment(text, m.index)) continue;
        // the old address beside the new one, as in a list of routes that takes both
        const around = text.slice(Math.max(0, m.index - 60), m.index + from.length + 60);
        if (around.includes(`${m[1]}${to}${m[1]}`)) continue;
        if (!LINK.test(text.slice(Math.max(0, m.index - 40), m.index).trimEnd())) { stuck.push({ file, line: line(m.index) }); continue; }
        places.push({ file, at: m.index, end: m.index + 1 + from.length, line: line(m.index), was: m[1] + from, next: m[1] + to });
      }
    }
    // also after a host, as a Worker route is written: "code.flisk.si/sign-in"
    const named = new RegExp(String.raw`(?:(?<![\w/-])|(?<=[\w-]\.[a-z]{2,6}))${esc(from)}(?![\w/-])`);
    for (const [file, text] of configs) if (named.test(text) && !text.includes(to)) stuck.push({ file, line: text.split("\n").findIndex((l) => named.test(l)) + 1 });
    if (places.length) out.push({ from, to, places, stuck });
  }
  return out;
}

// A page is a path, not a query (docs/adr/0137, flisk-sh/.github ADR-0024). The glossary says whether the rule holds.
export const pathRule = (glossary) => /\*\*A page is a path, not a query\*\*/i.test(String(glossary ?? ""));

// a link or route of a Flisk site's own that names a page after the question mark; `?page=` is left out, it mostly pages through a list
const QUERY_PAGE = /["'\x60](?:https:\/\/(?:[\w-]+\.)*flisk\.(?:si|sh))?(?:\/[\w/-]*)?\?(?:section|tab|view)=(?:[\w-]+|\$\{[^}"'\x60]*\})?/g;

/** Pure: [{ file, line, text }] for every page named by a query. `sources`: [{ file, text }]. */
export function queryPages(sources) {
  return sources.flatMap(({ file, text }) => text.split("\n").flatMap((line, i) => (COMMENT.test(line) ? [] : [...line.matchAll(QUERY_PAGE)].map((m) => ({ file, line: i + 1, text: m[0].slice(1) })))));
}

// The Flisk sites that serve a path for each page, so a link to an old address of theirs can be changed. `from` stood before `?section=`.
const MOVED = {
  "inference.flisk.si": { from: "/", under: "/", pages: { overview: "overview", usecases: "use-cases", keys: "keys", model: "model", usage: "usage", integrations: "integrations", docs: "docs" } },
  "fleet.flisk.si": { from: "/console", under: "/", pages: { start: "start", overview: "overview", pods: "pods", activity: "activity", usage: "activity", keys: "keys", try: "try", providers: "providers", limits: "limits", docs: "docs" } },
  "host.flisk.si": { from: "/console", under: "/", pages: { overview: "overview", hosts: "hosts", providers: "hosts", keys: "keys", docs: "developers" } },
  "chat.flisk.si": { from: "/settings", under: "/settings/", pages: { profile: "profile", usage: "usage", ai: "ai", github: "github", connectors: "connectors", computers: "computers" } },
};
const OLD_LINK = /https:\/\/((?:inference|fleet|host|chat)\.flisk\.si)(\/[\w-]*)?\?section=([\w-]+)(?![\w-])(&)?/g;

/** Pure: [{ at, end, was, next }] for each link in `text` to an old address of a site that has moved. */
export function oldLinks(text) {
  return [...String(text).matchAll(OLD_LINK)].flatMap((m) => {
    const [was, host, from = "/", name, more] = m, site = MOVED[host];
    if (from !== site.from || !Object.hasOwn(site.pages, name)) return [];
    return [{ at: m.index, end: m.index + was.length, was, next: `https://${host}${site.under}${site.pages[name]}${more ? "?" : ""}` }];
  });
}
