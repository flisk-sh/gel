// The sitemap of a live site (ADR 0066): is it there, does it list pages of this site that work, and what belongs in it when it is
// missing. Pure but for `get`, so tests can run every case. scripts/site-watch.mjs asks, lib/batch/sitemap.mjs writes the file.
import { posix } from "node:path";
import { addAssetsBlock, servedDir } from "./served-dir.mjs";
import { siteUrls } from "./safe-deploy.mjs";
import { nearestTest } from "./site-chrome-test.mjs";

export const MARK = "Written by GEL (flisk-sh/gel ADR 0066)";
const MAX_PAGES = 50; // pages opened for one site that needs a sitemap
const SAMPLE = 3; // listed pages opened per site and run
const FILE = /\.(?:xml|xsl|json|md|txt|gz|zip|js|css|png|jpe?g|svg|ico|webp|pdf)$/i;  // not .sh: citable.flisk.si/flisk.sh is a page about a site

const unescape = (s) => s.replace(/&(amp|lt|gt|quot|apos);/g, (_, n) => ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" })[n]);
const escape = (s) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c]);
const parse = (u, base) => { try { return new URL(u, base); } catch { return null; } };
const plain = (u) => String(u).replace(/[|`<>@\s]/g, "").slice(0, 120); // it ends up in a list an agent reads
const some = (list) => `${list.length} (${list.slice(0, 2).map(plain).join(", ")}${list.length > 2 ? ", ..." : ""})`;

const lines = (text) => text.split("\n").map((l) => l.trim()).filter(Boolean);
/** A sitemap may also be a text file with one address a line. */
const isTextMap = (text) => !text.includes("<") && lines(text).length > 0 && lines(text).every((l) => /^https?:\/\/\S+$/.test(l));

/** Every address in a sitemap, in order. */
export const locsOf = (map) => (isTextMap(map) ? lines(map) : [...map.matchAll(/<loc>([^<]*(?:<!\[CDATA\[[^\]<]*)?)/g)].map((m) => unescape(m[1].replace("<![CDATA[", "").trim())).filter(Boolean));

/** May any crawler (`User-agent: *`) open this path? The longest matching rule wins, and Allow wins a tie. */
export function robotsAllows(robots, path) {
  let inStar = false, naming = false, best = { length: -1, allow: true };
  for (const raw of robots.split("\n")) {
    const line = raw.split("#")[0], colon = line.indexOf(":");
    if (colon < 0) continue;
    const key = line.slice(0, colon).trim().toLowerCase(), value = line.slice(colon + 1).trim();
    if (key === "user-agent") { inStar = (naming && inStar) || value === "*"; naming = true; continue; }
    if (key !== "allow" && key !== "disallow") continue;
    naming = false;
    if (!inStar || !value) continue;
    const re = new RegExp(`^${value.replace(/[.+?^{}()|[\]\\]/g, "\\$&").replace(/\*+/g, ".*").replace(/\$(?!$)/g, "\\$")}`);
    if (re.test(path) && (value.length > best.length || (value.length === best.length && key === "allow"))) best = { length: value.length, allow: key === "allow" };
  }
  return best.allow;
}

const attr = (tag, name) => new RegExp(`\\b${name}\\s?=\\s?(?:"([^"]*)"|'([^']*)')`, "i").exec(tag)?.slice(1).find((x) => x !== undefined);
const same = (a, b) => a.replace(/\/$/, "") === b.replace(/\/$/, "");
const noindex = ({ headers, text }) => /noindex/i.test(headers["x-robots-tag"] ?? "")
  || [...text.matchAll(/<meta\b[^>]*>/gi)].some(([t]) => /^robots$/i.test(attr(t, "name") ?? "") && /noindex/i.test(attr(t, "content") ?? ""));

/** Is this answer a page a search engine may list under exactly this address? */
export function isPage(url, res) {
  if (res.status !== 200 || !/text\/html/i.test(res.headers["content-type"] ?? "") || noindex(res)) return false;
  const link = [...res.text.matchAll(/<link\b[^>]*>/gi)].map(([t]) => t).find((t) => /^canonical$/i.test(attr(t, "rel") ?? ""));
  const canonical = link && parse(unescape(attr(link, "href") ?? ""), url);
  return !canonical || same(canonical.href, url);
}

// The two addresses whose sitemap lists every live Flisk site, and the file that holds the list (lib/batch/every-site.mjs).
export const LISTS_ALL = { "flisk.si": { repo: "flisk.si", file: "sitemap.xml" }, "flisk.sh": { repo: "website", file: "_data/flisk_sites.json" } };
export const isFlisk = (h) => /(?:^|\.)flisk\.(?:si|sh)$/.test(h);

/** Pure: what is wrong with the text of a sitemap of `host`. */
export function judgeText(host, xml) {
  if (!isTextMap(xml) && !/<(?:urlset|sitemapindex)\b/.test(xml)) return ["is not a sitemap: it has no <urlset>".replace(/[<>]/g, "")];
  const locs = locsOf(xml), index = /<sitemapindex\b/.test(xml), out = [];
  if (!locs.length) return ["lists nothing"];
  const urls = locs.map((l) => [l, parse(l)]);
  const all = host in LISTS_ALL;
  const wrong = urls.filter(([, u]) => u?.protocol !== "https:" || (u.host !== host && !(all && isFlisk(u.host)))).map(([l]) => l);
  if (wrong.length) out.push(`lists addresses that are not ${all ? "Flisk sites" : `https://${host}/`}: ${some(wrong)}. ${all ? "It lists every live Flisk site and nothing else" : "Each site lists only its own pages"}`);
  if (!index) {
    const files = urls.filter(([, u]) => u?.host === host && (FILE.test(u.pathname) || u.hash || u.pathname.startsWith("/api/"))).map(([l]) => l);
    if (files.length) out.push(`lists files, API addresses or parts of a page, not pages: ${some(files)}`);
  }
  if (/<\?xml-stylesheet[^>]*\bxsl/i.test(xml)) out.push("is styled with XSL, which Chrome removed: a person sees one run-on line. Take the stylesheet out");
  const twice = [...new Set(locs.filter((l, i) => locs.indexOf(l) !== i))];
  if (twice.length) out.push(`lists addresses more than once: ${some(twice)}`);
  return out;
}

/** The sitemap of `host` that its robots.txt names. */
const namedMap = (rules, host) => rules.split("\n").map((l) => l.trim()).filter((l) => /^sitemap ?:/i.test(l)).map((l) => parse(l.slice(l.indexOf(":") + 1).trim())).find((u) => u?.host === host)?.href;

/** A few addresses, others on each run, so a long list is seen in turn. */
export function sample(list, turn, n = SAMPLE) {
  if (list.length <= n) return list;
  return Array.from({ length: n }, (_, i) => list[(turn * n + i) % list.length]);
}

// Nothing to conclude: a sign-in, a bot check, a limit, a pause, a server or network fault.
const unsure = (r) => !r.status || r.status >= 500 || [401, 403, 429].includes(r.status) || !!r.headers["cf-mitigated"];

/**
 * One live site. get(url) -> { status, headers, text, url } after redirects (status 0: no answer). links: the pages its front page links to.
 * before: addresses the last run reported; they are opened again, so a fault stays on the list until it is gone and not only while it is sampled.
 * Returns { problems: [text], write?: [address] }: write is the whole list for a sitemap GEL makes or made, when the site needs a new one.
 */
export async function checkSitemap({ site, links = [], get, turn = 0, before = [] }) {
  const { host, href: front } = new URL(site);
  const robots = await get(`https://${host}/robots.txt`);
  if (unsure(robots)) return { problems: [] };
  const rules = robots.status === 200 && !/html/i.test(robots.headers["content-type"] ?? "") ? robots.text : "";
  const named = namedMap(rules, host);
  const at = named ?? `https://${host}/sitemap.xml`;
  const map = await get(at);
  if (unsure(map)) return { problems: [] };
  const missing = map.status !== 200 || /html/i.test(map.headers["content-type"] ?? "");
  const ours = !missing && map.text.includes(MARK);
  const name = new URL(at).pathname;

  if (missing && name !== "/sitemap.xml") return { problems: [`robots.txt names ${plain(at)}, which is not a sitemap (it answers ${map.status}): serve it, or name the one that works`] };

  if (missing || ours) {
    const listed = ours ? locsOf(map.text) : [];
    const first = await get(front);
    if (unsure(first) || first.url !== front || !isPage(front, first) || !robotsAllows(rules, "/")) return { problems: [] };
    const pages = [front];
    const wanted = [...new Set([...listed, ...links])].filter((l) => { const u = parse(l); return u?.host === host && l !== front && !u.search && !u.hash && !FILE.test(u.pathname) && robotsAllows(rules, u.pathname); });
    let doubt = false;
    for (const url of wanted.slice(0, MAX_PAGES)) {
      const res = await get(url);
      if (unsure(res)) { doubt = true; if (listed.includes(url)) pages.push(url); continue; }
      // an app that answers every address with its front page has one page
      if (res.url === url && isPage(url, res) && res.text !== first.text) pages.push(url);
    }
    // a page that could not be read is asked again in the next run; a list that is already live waits for that
    if (ours && (doubt || pages.length === new Set(listed).size && pages.every((p) => listed.includes(p)))) return { problems: [] };
    return { problems: [], write: [front, ...pages.slice(1).sort((a, b) => (a < b ? -1 : 1))] };
  }

  // An address that moved away (tools.flisk.si to skills.flisk.si) has no sitemap of its own any more: the answer is the new
  // site's, which is checked under its own address. A front page that leads to a sign-in is not a move.
  const moved = (res) => { const to = parse(res.url)?.host; return !!to && to !== host && isFlisk(to) && !/^(?:login|account)\./.test(to); };
  if (moved(map)) return { problems: [] };
  const problems = judgeText(host, map.text).map((p) => `${name} ${p}`);
  if (problems.length && moved(await get(front))) return { problems: [] };
  if (!/<sitemapindex\b/.test(map.text)) {
    const own = locsOf(map.text).filter((l) => parse(l)?.host === host && !FILE.test(new URL(l).pathname));
    for (const url of new Set([...own.filter((l) => before.includes(plain(l))), ...sample(own, turn)])) {
      const look = async () => { const r = await get(url); return [404, 410].includes(r.status) ? `answers ${r.status}` : r.status === 200 && noindex(r) ? "says noindex" : null; };
      const first = await look();
      // a second look, as for every problem of the watch (ADR 0026)
      if (first && (await look()) === first) problems.push(`${name} lists ${plain(url)}, which ${first}`);
    }
  }
  return { problems };
}

const MAX_MAPS = 100; // sitemaps read behind one sitemap index
const challenged = (r) => [403, 429].includes(r.status) || !!r.headers["cf-mitigated"];

/**
 * What one live site brings to the list of every site on flisk.si: its front page first, then the pages of its own sitemap. Nothing when it is
 * closed to search engines or is not a page. kept: what the list holds now; it stays while the site cannot be read.
 */
export async function sitePages({ site, get, kept = [] }) {
  const { host, href: front } = new URL(site);
  const first = await get(front);
  if (!challenged(first)) {
    if (unsure(first)) return kept;
    if (first.url !== front || !isPage(front, first)) return [];
  }
  const robots = await get(`https://${host}/robots.txt`);
  const rules = robots.status === 200 && !/html/i.test(robots.headers["content-type"] ?? "") ? robots.text : "";
  if (!robotsAllows(rules, "/")) return [];
  const known = kept.length ? kept : [front];
  const map = await get(namedMap(rules, host) ?? `https://${host}/sitemap.xml`);
  if (unsure(map)) return known;
  if (map.status !== 200 || /html/i.test(map.headers["content-type"] ?? "")) return [front];
  const own = (l) => { const u = parse(l); return u?.host === host && u.protocol === "https:" ? u : null; };
  let locs = locsOf(map.text);
  if (/<sitemapindex\b/.test(map.text)) {
    const parts = [];
    for (const l of locs.filter(own).slice(0, MAX_MAPS)) {
      const part = await get(l);
      if (part.status !== 200) return known; // half a list would take out pages that work
      parts.push(...locsOf(part.text));
    }
    locs = parts;
  }
  const pages = locs.filter((l) => { const u = own(l); return u && !u.hash && !FILE.test(u.pathname) && !u.pathname.startsWith("/api/") && robotsAllows(rules, u.pathname + u.search); });
  return [...new Set([front, ...pages])];
}

/** Pure: a sitemap as Chrome shows it best: no comment, no stylesheet, one address a line. */
export const plainMap = (pages) => `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages.map((p) => `  <url><loc>${escape(p)}</loc></url>`).join("\n")}
</urlset>
`;

/** Pure: the listed pages the last run reported, as checkSitemap takes them in `before`. json: the watch's file. */
export function reportedPages(json) {
  try { return Object.values(JSON.parse(json).repos ?? {}).flat().flatMap((t) => / lists (https:\S+), which (?:answers|says) /.exec(t)?.[1] ?? []); } catch { return []; }
}

/** The files `placeFor` reads, so a caller that reads over the network can fetch them first. */
export const PLACE_FILES = [".github/workflows/gel.yml", "wrangler.toml", "wrangler.jsonc", "wrangler.json", ".gitignore", "package.json"];

/** Where this repository can serve a static /sitemap.xml for `host`: { dir, addAssets } or { why } when no rule can say. */
export function placeFor(read, paths, host) {
  if (read(".github/workflows/gel.yml") == null) return { why: "the repository does not run GEL" };
  const config = ["wrangler.toml", "wrangler.jsonc", "wrangler.json"].map((f) => read(f)).find((t) => t != null);
  if (config == null) return { why: "no wrangler file at the root" };
  const hosts = siteUrls(config).map((u) => new URL(u).host);
  if (hosts.length !== 1 || hosts[0] !== host) return { why: `the wrangler file at the root serves ${hosts.map(plain).join(", ") || "no custom domain"}` };
  const { dir, addAssets, why } = servedDir(read, paths);
  return dir ? { dir, addAssets } : { why };
}

export const sitemapXml = (pages) => `<?xml version="1.0" encoding="UTF-8"?>
<!-- ${MARK} from the pages this site links to. GEL adds new pages and takes out dead ones. To keep the list by hand, remove this line. -->
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages.map((p) => `  <url><loc>${escape(p)}</loc></url>`).join("\n")}
</urlset>
`;

const SOURCE = /\.(?:[cm]?[jt]s|[jt]sx)$/;
const NOT_SOURCE = /(?:(^|\/)(node_modules|dist|build|vendor|tests?|__tests__|e2e|fixtures?|scripts|docs|public)\/)|(?:\.(?:test|spec|d)\.[cm]?[jt]sx?$)/;
const MAX_SOURCES = 80;
// one whole string that is a robots.txt: it starts with a group and ends with an escaped newline
const ROBOTS_LITERAL = /(?:'User-agent:(?:[^'\\\n]|\\.)*'|"User-agent:(?:[^"\\\n]|\\.)*")/gi;

/** Pure: names the sitemap where the repository keeps its robots.txt. Returns { file?: { path, content }, source?, note }. */
export function nameInRobots(read, paths, dir, url) {
  const file = `${dir}/robots.txt`;
  const old = read(file);
  if (old != null) {
    if (/^sitemap ?:/im.test(old)) return { note: `${file} names a sitemap already` };
    return { file: { path: file, content: `${old.trimEnd()}\n\nSitemap: ${url}\n` }, note: `${file} names it` };
  }
  const elsewhere = { note: "robots.txt is built in code GEL cannot edit by rule, so it does not name the sitemap yet; https://flisk.si/robots.txt does" };
  const sources = paths.filter((f) => SOURCE.test(f) && !NOT_SOURCE.test(f));
  if (sources.length > MAX_SOURCES) return elsewhere;
  const found = sources.map((path) => ({ path, text: read(path) ?? "" })).filter(({ text }) => /robots\.txt|user-agent: ?\*/i.test(text));
  if (!found.length) return { file: { path: file, content: `User-agent: *\nAllow: /\n\nSitemap: ${url}\n` }, note: `${file} is new and names it` };
  const hits = found.flatMap(({ path, text }) => [...text.matchAll(ROBOTS_LITERAL)].filter(([t]) => t.slice(0, -1).endsWith("\\n")).map((m) => ({ path, text, m })));
  if (hits.length !== 1 || /sitemap:/i.test(found.map((f) => f.text).join("\n"))) return elsewhere;
  const [{ path, text, m }] = hits;
  const end = m.index + m[0].length - 1;
  return { file: { path, content: `${text.slice(0, end)}Sitemap: ${url}\\n${text.slice(end)}` }, source: true, note: `the robots.txt in ${path} names it` };
}

const TEST_MARK = `// ${MARK}`;
const testSource = ({ ext, runner }, file, robots, origin) => {
  const node = runner === "node:test";
  const equal = (a, b) => (node ? `assert.deepEqual(${a}, ${b});` : `expect(${a}).toEqual(${b});`);
  const str = /ts$/.test(ext) ? ": string" : "";
  return `${TEST_MARK}. It reads the files; what the live site answers is watched by GEL's Site watch.
import { readFileSync } from "node:fs";
import { join } from "node:path";
${node ? 'import { test } from "node:test";\nimport assert from "node:assert/strict";' : `import { expect, test } from "${runner}";`}

const read = (file${str}) => readFileSync(join(import.meta.dirname, file), "utf8");
const pages = Array.from(read(${JSON.stringify(file)}).matchAll(/<loc>([^<]+)<\\/loc>/g), (m) => String(m[1]));
const front = ${JSON.stringify(`${origin}/`)};

test("the sitemap lists the front page and only pages of this site, each once", () => {
  ${equal("pages.slice(0, 1)", "[front]")}
  ${equal("pages.filter((p) => !p.startsWith(front))", "[]")}
  ${equal("pages.length", "new Set(pages).size")}
});
${robots ? `
test("robots.txt names the sitemap", () => {
  ${equal(`read(${JSON.stringify(robots)}).includes(${JSON.stringify(`Sitemap: ${origin}/sitemap.xml`)})`, "true")}
});
` : ""}`;
};

/** Every file for one repository: { files, notes } or { skip }. */
export function planSitemap(read, paths, { host, pages }) {
  const place = placeFor(read, paths, host);
  if (place.why) return { skip: place.why };
  const path = `${place.dir}/sitemap.xml`;
  const old = read(path);
  if (old != null && !old.includes(MARK)) return { skip: `${path} is kept by hand` };
  const files = [{ path, content: sitemapXml(pages) }];
  const notes = [`${path} lists ${pages.length} ${pages.length === 1 ? "page" : "pages"}`];
  if (place.addAssets) {
    files.push({ path: "wrangler.toml", content: addAssetsBlock(read("wrangler.toml"), place.dir) });
    notes.push(`wrangler.toml serves the folder ${place.dir}/`);
  }
  let robots = nameInRobots(read, paths, place.dir, `https://${host}/sitemap.xml`);
  const near = nearestTest(path, paths, read);
  // a change of code without a test waits for a person (ADR 0037)
  if (robots.source && !near) robots = { note: "robots.txt is in code and the repository has no test GEL can write beside, so it is not changed; https://flisk.si/robots.txt names the sitemap" };
  if (robots.file) files.push(robots.file);
  notes.push(robots.note);
  if (near) {
    const test = posix.join(near.dir, `sitemap${near.ext}`);
    const kept = read(test);
    if (kept == null) files.push({ path: test, content: testSource(near, posix.relative(near.dir, path), robots.file && posix.relative(near.dir, robots.file.path), `https://${host}`) });
    else if (!kept.startsWith(TEST_MARK)) notes.push(`${test} is there already, so GEL wrote no test`);
  } else notes.push("no test: the repository has none in a runner GEL can write for");
  return { files, notes };
}
