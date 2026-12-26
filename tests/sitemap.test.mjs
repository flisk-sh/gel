// The sitemap check of the Site watch and the batch producer that writes a missing sitemap (ADR 0066).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkSitemap, isPage, reportedPages, judgeText, locsOf, MARK, nameInRobots, placeFor, planSitemap, plainMap, robotsAllows, sample, sitemapXml, sitePages } from "../lib/sitemap.mjs";
import producer, { TITLE, wantedMaps } from "../lib/batch/sitemap.mjs";
import everySite, { liveSites } from "../lib/batch/every-site.mjs";
import { run as testsWithChange } from "../guards/tests-with-change/index.mjs";

const S = "https://a.flisk.si/";
const map = (...urls) => `<urlset xmlns="x">${urls.map((u) => `<url><loc>${u}</loc></url>`).join("")}</urlset>`;
const html = (text = "", over = {}) => ({ status: 200, headers: { "content-type": "text/html" }, text, ...over });
const xml = (text) => ({ status: 200, headers: { "content-type": "application/xml" }, text });
const plain = (text) => ({ status: 200, headers: { "content-type": "text/plain" }, text });
const gone = { status: 404, headers: { "content-type": "text/html" }, text: "gone" };
/** A site as { path: answer }; every other path is a 404. asked: the addresses that were opened. */
const site = (pages) => { const asked = []; return { asked, get: async (u) => { asked.push(u); return { url: u, ...(pages[u.replace(/^https:\/\/a\.flisk\.si/, "")] ?? gone) }; } }; };
const check = (pages, over = {}) => checkSitemap({ site: S, get: site(pages).get, ...over });

test("addresses of other sites, files and doubles are found: the list flisk.si served until December 26, 2026", () => {
  const p = judgeText("a.flisk.si", map(S, "https://b.flisk.si/x", "http://a.flisk.si/y", `${S}llms.txt`, `${S}#waitlist`, `${S}api/tools`, S));
  assert.match(p[0], /not https:\/\/a\.flisk\.si\/: 2 \(https:\/\/b\.flisk\.si\/x, http:\/\/a\.flisk\.si\/y\)/);
  assert.match(p[1], /not pages: 3/);
  assert.match(p[2], /more than once: 1/);
  assert.deepEqual(judgeText("a.flisk.si", map(S, `${S}about/`, `${S}flisk.sh`)), []);
  assert.deepEqual(judgeText("a.flisk.si", `<sitemapindex><sitemap><loc>${S}one.xml</loc></sitemap></sitemapindex>`), []);
  assert.match(judgeText("a.flisk.si", `<?xml-stylesheet type="text/xsl" href="/s.xsl"?>${map(S)}`)[0], /styled with XSL/);
  assert.match(judgeText("a.flisk.si", "User-agent: *")[0], /not a sitemap/);
});

test("robots.txt is read as a crawler reads it", () => {
  const r = "User-agent: *\nAllow: /$\nDisallow: /wiki/\nDisallow: /*?q=\n\nUser-agent: GPTBot\nDisallow: /\n";
  assert.deepEqual(["/", "/about", "/wiki/x", "/s?q=1"].map((p) => robotsAllows(r, p)), [true, true, false, false]);
  assert.equal(robotsAllows("User-agent: a\nUser-agent: *\nDisallow: /", "/"), false);
  assert.equal(robotsAllows("User-agent: *\nDisallow: /\nAllow: /$", "/"), true);
  assert.equal(robotsAllows("", "/x"), true);
});

test("a page that is noindex, or has another canonical address, is not listed", () => {
  assert.equal(isPage(`${S}x`, html('<link rel="canonical" href="https://a.flisk.si/x/">')), true);
  assert.equal(isPage(`${S}x`, html('<link href="/" rel="canonical">')), false);
  assert.equal(isPage(`${S}x`, html('<meta content="noindex, follow" name="robots">')), false);
  assert.equal(isPage(`${S}x`, html("", { headers: { "content-type": "text/html", "x-robots-tag": "noindex" } })), false);
  assert.equal(isPage(`${S}x`, plain("x")), false);
});

test("a site with no sitemap gets the pages that may be listed", async () => {
  const links = ["about", "hidden", "private/x", "gone", "logo.png", "app", "moved"].map((p) => S + p);
  const r = await check({
    "/": html("front"), "/robots.txt": plain("User-agent: *\nDisallow: /private/"), "/about": html("about"), "/app": html("front"),
    "/hidden": html('<meta name="robots" content="noindex">'), "/private/x": html("x"), "/moved": html("m", { url: `${S}about` }),
  }, { links });
  assert.deepEqual(r, { problems: [], write: [S, `${S}about`] });
});

test("an app that answers /sitemap.xml with its front page has no sitemap", async () => {
  assert.deepEqual((await check({ "/": html("app"), "/sitemap.xml": html("app") })).write, [S]);
});

test("a site that is closed to search engines, or cannot be judged, is left alone", async () => {
  const none = { problems: [] };
  assert.deepEqual(await check({ "/": html('<meta name="robots" content="noindex">') }), none);
  assert.deepEqual(await check({ "/": html(), "/robots.txt": plain("User-agent: *\nDisallow: /") }), none);
  assert.deepEqual(await check({ "/": html("sign in", { url: "https://login.flisk.si/" }) }), none);
  for (const status of [0, 401, 403, 429, 503]) assert.deepEqual(await check({ "/": html(), "/sitemap.xml": { ...gone, status } }), none);
  assert.deepEqual(await check({ "/": html(), "/robots.txt": { ...gone, headers: { "cf-mitigated": "challenge" } } }), none);
});

test("a dead page in the list is a problem when a second look agrees", async () => {
  const pages = { "/": html(), "/sitemap.xml": xml(map(S, `${S}old`)) };
  assert.deepEqual((await check(pages)).problems, [`/sitemap.xml lists ${S}old, which answers 404`]);
  let n = 0;
  const get = async (u) => (u.endsWith("/old") && n++ ? { url: u, ...html() } : site(pages).get(u));
  assert.deepEqual((await checkSitemap({ site: S, get })).problems, []);
});

test("a page reported before is looked at again in each run, until it works or leaves the list", async () => {
  const urls = Array.from({ length: 9 }, (_, i) => `${S}${i}`);
  const pages = { "/sitemap.xml": xml(map(...urls)), ...Object.fromEntries(urls.slice(0, 8).map((_, i) => [`/${i}`, html()])) };
  const text = `/sitemap.xml lists ${S}8, which answers 404`;
  const before = reportedPages(JSON.stringify({ repos: { "o/a": [`Live site ${S}: ${text}`, "Live site https://b.flisk.si/: answers 500"] } }));
  assert.deepEqual(before, [`${S}8`]);
  assert.deepEqual((await check(pages, { before })).problems, [text]);
  assert.deepEqual((await check(pages)).problems, []);
  assert.deepEqual((await check({ ...pages, "/8": html() }, { before })).problems, []);
  assert.deepEqual(reportedPages(""), []);
});

test("a robots.txt that names a sitemap that is gone is reported, and no second one is written", async () => {
  const r = await check({ "/": html(), "/robots.txt": plain(`Sitemap: ${S}sitemap-index.xml`) });
  assert.equal(r.write, undefined);
  assert.match(r.problems[0], /robots\.txt names https:\/\/a\.flisk\.si\/sitemap-index\.xml, which is not a sitemap \(it answers 404\)/);
});

test("a long list is seen in turn, a few pages a run, and the sitemap robots.txt names is the one read", async () => {
  const urls = Array.from({ length: 7 }, (_, i) => `${S}${i}`);
  assert.equal(new Set([0, 1, 2].flatMap((t) => sample(urls, t))).size, 7);
  const s = site({ "/robots.txt": plain(`Sitemap: https://b.flisk.si/sitemap.xml\nSitemap: ${S}map.xml`), "/map.xml": xml(map(...urls)), ...Object.fromEntries(urls.map((_, i) => [`/${i}`, html()])) });
  assert.deepEqual(await checkSitemap({ site: S, get: s.get, turn: 1 }), { problems: [] });
  assert.deepEqual(s.asked.slice(1), [`${S}map.xml`, `${S}3`, `${S}4`, `${S}5`]);
});

test("the list GEL wrote follows the site: new pages in, dead ones out; unchanged or in doubt, it stays", async () => {
  const ours = { "/": html("front"), "/a": html("a"), "/b": html("b"), "/sitemap.xml": xml(sitemapXml([S, `${S}a`])) };
  assert.deepEqual(await check(ours, { links: [`${S}a`] }), { problems: [] });
  assert.deepEqual((await check(ours, { links: [`${S}b`] })).write, [S, `${S}a`, `${S}b`]);
  assert.deepEqual((await check({ ...ours, "/a": gone })).write, [S]);
  assert.deepEqual(await check({ ...ours, "/a": { ...gone, status: 503 } }, { links: [`${S}b`] }), { problems: [] });
});

const WRANGLER = 'name = "a"\nroutes = [{ pattern = "a.flisk.si", custom_domain = true }]\n\n[assets]\ndirectory = "./public"\n';
const repo = (over = {}) => {
  const files = { ".github/workflows/gel.yml": "x", "wrangler.toml": WRANGLER, "public/icon.svg": "x", "test/a.test.js": 'import { test } from "bun:test";', ...over };
  return [(p) => files[p] ?? null, Object.keys(files).filter((p) => files[p] != null)];
};
const plan = (over, pages = [S, `${S}x?a=1&b=2`]) => planSitemap(...repo(over), { host: "a.flisk.si", pages });
const file = (out, path) => out.files.find((f) => f.path === path)?.content;

test("the plan writes the sitemap, names it in robots.txt and brings a test", () => {
  const out = plan({ "public/robots.txt": "User-agent: *\nAllow: /\n" });
  assert.deepEqual(locsOf(file(out, "public/sitemap.xml")), [S, `${S}x?a=1&b=2`]);
  assert.match(file(out, "public/sitemap.xml"), /a=1&amp;b=2/);
  assert.equal(file(out, "public/robots.txt"), `User-agent: *\nAllow: /\n\nSitemap: ${S}sitemap.xml\n`);
  assert.match(file(out, "test/sitemap.test.js"), /from "bun:test"[\s\S]*"\.\.\/public\/sitemap\.xml"[\s\S]*"\.\.\/public\/robots\.txt"/);
  assert.match(file(plan({}), "public/robots.txt"), /^User-agent: \*\nAllow: \/\n/);
});

test("a robots.txt written as one string in code gets the line; one built from parts is left and said", () => {
  const code = "if (p === '/robots.txt') return new Response('User-agent: *\\nAllow: /$\\n', {});";
  const out = plan({ "src/index.js": code });
  assert.equal(file(out, "src/index.js"), code.replace("/$\\n'", `/$\\nSitemap: ${S}sitemap.xml\\n'`));
  assert.equal(file(out, "public/robots.txt"), undefined);
  const parts = plan({ "src/index.js": "case '/robots.txt': return text(['User-agent: *', 'Allow: /$'].join('\\n'))" });
  assert.deepEqual(parts.files.map((f) => f.path), ["public/sitemap.xml", "test/sitemap.test.js"]);
  assert.match(parts.notes.join(), /cannot edit by rule/);
  // code without a test GEL can write is not changed (ADR 0037)
  assert.equal(file(plan({ "src/index.js": code, "test/a.test.js": null }), "src/index.js"), undefined);
  assert.match(nameInRobots(...repo({ "public/robots.txt": "Sitemap: https://x/" }), "public", "u").note, /already/);
});

test("a sitemap kept by hand stays, and GEL says why it cannot place one", () => {
  assert.match(plan({ "public/sitemap.xml": map(S) }).skip, /kept by hand/);
  assert.ok(plan({ "public/sitemap.xml": `<!-- ${MARK} -->` }).files);
  const why = (over) => placeFor(...repo(over), "a.flisk.si").why;
  assert.match(why({ ".github/workflows/gel.yml": null }), /does not run GEL/);
  assert.match(why({ "wrangler.toml": null }), /no wrangler file/);
  assert.match(why({ "wrangler.toml": WRANGLER.replace("}]", '}, { pattern = "b.flisk.si", custom_domain = true }]') }), /serves a\.flisk\.si, b\.flisk\.si/);
  assert.match(why({ "wrangler.toml": `${WRANGLER}run_worker_first = true\n` }), /run_worker_first/);
});

test("the producer reads the watch's list, only while it is fresh, and plans only those repositories", () => {
  const now = Date.parse("2026-12-26T12:00:00Z");
  const json = (at) => JSON.stringify({ at, sitemaps: { "o/a": { host: "a.flisk.si", pages: [S] } } });
  const state = wantedMaps(json("2026-12-26T06:00:00Z"), now);
  assert.deepEqual(Object.keys(state), ["o/a"]);
  assert.deepEqual(wantedMaps(json("2026-12-24T06:00:00Z"), now), {});
  assert.deepEqual(wantedMaps("", now), {});
  const [read, paths] = repo();
  const ctx = { read, tree: () => ({ tree: paths.map((path) => ({ path, type: "blob" })) }), state };
  assert.equal(producer.plan({ ...ctx, repo: "o/a" }).files[0].path, "public/sitemap.xml");
  assert.ok(producer.plan({ ...ctx, repo: "o/b" }).skip);
});

test("a batch that changes code for the sitemap owes a test, as for the header (ADR 0037)", () => {
  const changes = [{ file: "src/index.js", status: "M" }];
  assert.equal(testsWithChange({ changes, ctx: { prHead: "gel/batch", subjects: [TITLE] } }).pass, false);
});

test("gel.flisk.si has a sitemap of its own and names it", () => {
  const read = (f) => readFileSync(new URL(`../site/public/${f}`, import.meta.url), "utf8");
  assert.deepEqual(judgeText("gel.flisk.si", read("sitemap.xml")), []);
  assert.match(read("robots.txt"), /^Sitemap: https:\/\/gel\.flisk\.si\/sitemap\.xml$/m);
});

test("flisk.si and flisk.sh may list every Flisk site, and nothing else", () => {
  assert.deepEqual(judgeText("flisk.si", map("https://flisk.si/", "https://games.flisk.si/", "https://flisk.sh/docs/")), []);
  assert.match(judgeText("flisk.sh", map("https://flisk.sh/", "https://notflisk.si/", "http://games.flisk.si/"))[0], /not Flisk sites: 2/);
});

test("a site brings its front page and the pages of its own sitemap, also behind an index", async () => {
  const pages = (p, over = {}) => sitePages({ site: S, get: site(p).get, ...over });
  const front = { "/": html("front") };
  assert.deepEqual(await pages(front), [S]);
  assert.deepEqual(await pages({ ...front, "/robots.txt": plain("User-agent: *\nDisallow: /no"), "/sitemap.xml": xml(map(`${S}b`, S, `${S}b`, `${S}no`, `${S}x.md`, `${S}api/x`, "https://b.flisk.si/")) }), [S, `${S}b`]);
  const index = xml(`<sitemapindex><sitemap><loc>${S}1.xml</loc></sitemap><sitemap><loc>${S}2.xml</loc></sitemap></sitemapindex>`);
  assert.deepEqual(await pages({ ...front, "/sitemap.xml": index, "/1.xml": xml(map(`${S}a`)), "/2.xml": xml(map(`${S}b`)) }), [S, `${S}a`, `${S}b`]);
  // in doubt, what is listed stays; a bot check on the front page says nothing about the site
  const kept = [S, `${S}old`];
  assert.deepEqual(await pages({ ...front, "/sitemap.xml": index, "/1.xml": xml(map(`${S}a`)) }, { kept }), kept);
  assert.deepEqual(await pages({ "/": { ...gone, status: 502 } }, { kept }), kept);
  assert.deepEqual(await pages({ "/": { ...gone, status: 403 }, "/sitemap.xml": xml(map(`${S}a`)) }), [S, `${S}a`]);
  // closed, moved or paused: not in the list
  for (const p of [{ "/": html('<meta name="robots" content="noindex">') }, { "/": html("x", { url: "https://login.flisk.si/" }) }, { "/": { ...gone, status: 503 } }, { ...front, "/robots.txt": plain("User-agent: *\nDisallow: /") }]) assert.deepEqual(await pages(p), []);
});

test("the every-site producer writes both lists: a new site at once, a few pages later", () => {
  const G = "https://games.flisk.si/", V = "https://videos.flisk.si/", H = "https://flisk.sh/", F = "https://flisk.si/";
  const now = Date.parse("2026-12-26T12:00:00Z");
  const state = liveSites(JSON.stringify({ at: "2026-12-26T06:00:00Z", sites: [[V, `${V}latest`], [F, `${F}about/`], [G], [H, `${H}docs/`]] }), now);
  assert.deepEqual(liveSites(JSON.stringify({ at: "2026-12-24T06:00:00Z", sites: [[G]] }), now), []);
  const run = (repo, text, s = state) => everySite.plan({ repo: `o/${repo}`, read: () => text, state: s });
  // flisk.si keeps its own pages first, from its own file; then the front pages, then the rest
  assert.deepEqual(locsOf(run("flisk.si", plainMap([F, `${F}new/`, V])).files[0].content), [F, `${F}new/`, H, G, V, `${H}docs/`, `${V}latest`]);
  assert.deepEqual(JSON.parse(run("website", JSON.stringify([G])).files[0].content), [F, G, V, `${F}about/`, `${V}latest`]);
  assert.match(run("website", JSON.stringify([F, G, V, `${F}about/`, `${V}latest`])).skip, /every live site is listed/);
  assert.match(run("website", JSON.stringify([F, G, V, `${V}latest`])).skip, /1 changed pages/);
  assert.match(run("website", JSON.stringify([F, G, V]), [[G]]).skip, /not believed/);
  assert.match(run("website", "[]", []).skip, /no fresh list/);
  assert.match(run("games", "").skip, /does not list/);
  assert.match(run("website", null).skip, /is not there/);
  const text = JSON.stringify({ at: new Date().toISOString(), sites: [[G]] });
  const api = (path) => (path.includes("/blobs/abc") ? { content: Buffer.from(text).toString("base64") } : { content: "", sha: "abc" });
  assert.deepEqual(everySite.setup({ api, org: "o" }), [[G]]);
});

test("a text file with one address a line is a sitemap too, as badges.flisk.si has", () => {
  assert.deepEqual(locsOf(`${S}\n${S}a\n`), [S, `${S}a`]);
  assert.deepEqual(judgeText("a.flisk.si", `${S}\n${S}a\n`), []);
  assert.match(judgeText("a.flisk.si", `${S}\nhello`)[0], /not a sitemap/);
});
