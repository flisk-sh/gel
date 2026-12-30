import { test } from "node:test";
import assert from "node:assert/strict";
import { brokenSites, byRepo, chromeGaps, judge, ownersOf, seoGaps, visit } from "../lib/site-watch.mjs";
import { counted } from "../lib/red-defaults.mjs";
import { siteUrl, siteUrls } from "../lib/safe-deploy.mjs";

const URL_ = "https://games.flisk.si/";
const page = (over = {}) => ({ method: "Network.responseReceived", params: { type: "Document", response: { url: URL_, status: 200, mimeType: "text/html", headers: {}, ...over } } });
const thrown = (url, description) => ({ method: "Runtime.exceptionThrown", params: { exceptionDetails: { url, lineNumber: 224, text: "Uncaught", exception: { description } } } });
const drawn = { empty: false, links: [] };
const bad = [page(), thrown(`${URL_}app.js`, "SyntaxError: Unexpected token ')'")];

test("a script that does not parse and an empty page are found although everything answers 200", () => {
  const r = judge({ url: URL_, events: bad, seen: { empty: true } });
  assert.equal(r.state, "broken");
  assert.match(r.problems[0].text, /SyntaxError: Unexpected token '\)' \(\/app\.js:225\)/);
  assert.match(r.problems[1].text, /the page is empty/);
});

test("a page that draws and throws nothing works", () => {
  assert.deepEqual(judge({ url: URL_, events: [page()], seen: drawn }), { state: "ok", problems: [] });
});

test("a third party's script error is not ours; one from a shared Flisk host is", () => {
  const events = [page(), thrown("https://cdn.example/x.js", "Error: x"), thrown("https://flisk.si/assets/bar.js", "TypeError: y")];
  assert.equal(judge({ url: URL_, events: events.slice(0, 2), seen: drawn }).state, "ok");
  assert.equal(judge({ url: URL_, events, seen: drawn }, (h) => h.endsWith("flisk.si")).problems[0].host, "flisk.si");
});

test("a missing script of the site is found; one this watch blocks is not", () => {
  const missing = { method: "Network.responseReceived", params: { type: "Script", response: { url: `${URL_}gone.js`, status: 404 } } };
  const sent = { method: "Network.requestWillBeSent", params: { requestId: "1", request: { url: `${URL_}a.js` } } };
  const failed = (over) => ({ method: "Network.loadingFailed", params: { requestId: "1", type: "Script", errorText: "net::ERR_FAILED", ...over } });
  assert.match(judge({ url: URL_, events: [page(), missing], seen: drawn }).problems[0].text, /\/gone\.js answers 404/);
  assert.match(judge({ url: URL_, events: [page(), sent, failed({ blockedReason: "csp" })], seen: drawn }).problems[0].text, /\/a\.js did not load: csp/);
  assert.equal(judge({ url: URL_, events: [page(), sent, failed({ blockedReason: "inspector" })], seen: drawn }).state, "ok");
});

test("a server error is broken; an announced pause, a sign-in wall and an API are not", () => {
  const state = (over) => judge({ url: URL_, events: [page(over)], seen: { empty: true } }).state;
  assert.equal(state({ status: 503 }), "broken");
  assert.equal(state({ status: 503, headers: { "Retry-After": "3600" } }), "skipped");
  assert.equal(state({ status: 401 }), "skipped");
  assert.equal(state({ mimeType: "application/json" }), "skipped");
});

test("a page Cloudflare does not let us see is unknown, never broken", () => {
  assert.equal(judge({ url: URL_, events: [page({ status: 403, headers: { "cf-mitigated": "challenge" } })], seen: { empty: true } }).state, "unknown");
  assert.equal(judge({ url: URL_, events: [], seen: drawn }).state, "unknown");
});

test("a front page that moved to another of our addresses says so for good", () => {
  const old = "https://demo.flisk.sh/";
  const moved = (status, to, from = old) => judge({ url: from, seen: drawn, events: [{ method: "Network.requestWillBeSent", params: { type: "Document", request: { url: to }, redirectResponse: { url: from, status } } }, page({ url: to })] });
  assert.match(moved(302, "https://demo.flisk.si/").problems[0].text, /demo\.flisk\.si with 302, a temporary redirect/);
  assert.equal(moved(307, "https://demo.flisk.si/").problems[0].host, "demo.flisk.sh");
  for (const fine of [moved(301, "https://demo.flisk.si/"), moved(308, "https://demo.flisk.si/"), moved(302, "https://login.flisk.si/"), moved(302, "https://account.flisk.si/"), moved(302, "https://app.flisk.si/"),
    moved(302, "https://publish.flisk.si/auth/github"), moved(302, "https://demo.flisk.sh/en/"), moved(302, "https://github.com/x"),
    moved(302, "https://demo.flisk.si/d/1", "https://demo.flisk.sh/new")]) assert.equal(fine.state, "ok");
});

// Each look is one entry: the events Chrome sent, and what the page showed.
const browserOf = (looks) => {
  const events = [];
  let n = 0;
  const open = async () => {
    const { events: sent, seen, fail } = looks[n];
    const sessionId = `s${n++}`;
    if (fail) throw new Error(fail);
    events.push(...sent.map((e) => ({ ...e, sessionId })));
    return { sessionId, evaluate: async () => { if (seen instanceof Error) throw seen; return seen; }, close: async () => {} };
  };
  return { browser: { events }, open, looks: () => n };
};

test("a problem counts only when the second look sees it too", async () => {
  const once = browserOf([{ events: bad, seen: { empty: true } }, { events: [page()], seen: drawn }]);
  assert.equal((await visit(once.browser, URL_, undefined, { open: once.open })).state, "ok");
  const twice = browserOf([{ events: bad, seen: { empty: true } }, { events: bad, seen: { empty: true } }]);
  assert.equal((await visit(twice.browser, URL_, undefined, { open: twice.open })).problems.length, 2);
  const fine = browserOf([{ events: [page()], seen: drawn }]);
  await visit(fine.browser, URL_, undefined, { open: fine.open });
  assert.equal(fine.looks(), 1);
});

test("a look that fails by itself does not make a site broken; a site that does not open is", async () => {
  const odd = browserOf([{ events: [page()], seen: new Error("Uncaught") }]);
  assert.equal((await visit(odd.browser, URL_, undefined, { open: odd.open })).state, "ok");
  const down = browserOf([{ fail: "net::ERR_NAME_NOT_RESOLVED" }, { fail: "net::ERR_NAME_NOT_RESOLVED" }]);
  assert.match((await visit(down.browser, URL_, undefined, { open: down.open })).problems[0].text, /does not open/);
});

test("a problem goes to the repository that serves the faulty host", () => {
  const repoOf = (h) => ({ "games.flisk.si": "o/games", "flisk.si": "o/flisk.si" })[h];
  const visits = [{ url: URL_, problems: [{ host: "games.flisk.si", text: "a" }, { host: "flisk.si", text: "b" }] }];
  assert.deepEqual(byRepo(visits, repoOf), { "o/games": [`Live site ${URL_}: a`], "o/flisk.si": [`Live site ${URL_}: b`] });
});

test("a list older than a day, or an unreadable one, reports nothing", () => {
  const now = Date.parse("2026-12-23T12:00:00Z");
  const json = (at) => JSON.stringify({ at, repos: { "o/a": ["x"] } });
  assert.deepEqual(brokenSites(json("2026-12-23T06:00:00Z"), now), { "o/a": ["x"] });
  assert.deepEqual(brokenSites(json("2026-12-21T06:00:00Z"), now), {});
  assert.deepEqual(brokenSites("", now), {});
});

test("every custom domain of a config is read, and siteUrl still gives the first", () => {
  const config = 'routes = [{ pattern = "a.flisk.si", custom_domain = true }, { pattern = "b.flisk.si", custom_domain = true }]';
  assert.deepEqual(siteUrls(config), ["https://a.flisk.si", "https://b.flisk.si"]);
  assert.equal(siteUrl(config), "https://a.flisk.si");
  assert.equal(siteUrl("name = 'x'"), null);
});

const FLISK = (h) => h.endsWith("flisk.si");
const withHeader = (over) => judge({ url: URL_, events: [page()], seen: { ...drawn, url: URL_, front: true, bare: false, header: "named", ...over } }, FLISK);

test("the small header without a name is a problem of flisk.si, on inner pages too", () => {
  assert.equal(withHeader({}).state, "ok");
  const r = withHeader({ header: "small", front: false });
  assert.equal(r.problems[0].host, "flisk.si");
  assert.match(r.problems[0].text, /no name on games\.flisk\.si: add this site to _data\/catalog\.yml/);
});

test("a front page with no header is the site's own problem; an inner page is left to the site-chrome guard", () => {
  assert.equal(withHeader({ header: "none" }).problems[0].host, "games.flisk.si");
  assert.equal(withHeader({ header: "none", front: false }).state, "ok");
});

test("a page that says why it is bare, and a redirect to another site, are left alone", () => {
  assert.equal(withHeader({ header: "none", bare: true }).state, "ok");
  assert.equal(withHeader({ header: "none", url: "https://login.example/" }).state, "ok");
});

test("a shared host belongs to the repository that serves it, not to the first one that names it as homepage", () => {
  const owner = ownersOf([
    { repo: "o/live-preview", urls: [], cname: [], homepage: "https://flisk.si" },
    { repo: "o/flisk.si", urls: [], cname: ["flisk.si"], homepage: "https://flisk.si" },
    { repo: "o/games", urls: ["https://games.flisk.si"], cname: [], homepage: "" },
    { repo: "o/studio", urls: [], cname: [], homepage: "https://studio.flisk.si/" },
  ]);
  assert.deepEqual([...owner], [["games.flisk.si", "o/games"], ["flisk.si", "o/flisk.si"], ["studio.flisk.si", "o/studio"]]);
});

test("a front page that works is told what a search engine misses", () => {
  const url = "https://voto.flisk.si/";
  const head = { description: "", image: "", canonical: "", lang: "en", noindex: false };
  const look = (over = {}, more = {}) => ({ url, state: "ok", seen: { url, title: "Voto", head: { ...head, ...over } }, ...more });
  const [gap] = seoGaps(look());
  assert.equal(gap.host, "voto.flisk.si");
  assert.match(byRepo([{ url, problems: [gap] }], () => "flisk-sh/voto")["flisk-sh/voto"][0], /^Live site https:\/\/voto\.flisk\.si\/: for search engines, its front page lacks: a <title> that names Flisk, a meta description, a canonical link to its own address, og:image\. /);
  const full = { description: "d", image: "i.png", canonical: "https://voto.flisk.si" };
  assert.deepEqual(seoGaps({ url, state: "ok", seen: { url: `${url}?a=1`, title: "Voto by Flisk", head: { ...head, ...full } } }), []);
  assert.match(seoGaps(look({ ...full, canonical: "https://flisk.si/" }))[0].text, /lacks: a <title> that names Flisk, a canonical link to its own address\. /);
  assert.deepEqual(seoGaps(look({ noindex: true })), []);
  assert.deepEqual(seoGaps(look({}, { state: "unknown" })), []);
  assert.deepEqual(seoGaps({ url, state: "ok", seen: { url: "https://login.flisk.si/", title: "Sign in", head } }), []);
});

test("a front page with the shared bar only lacks a header, and one line in flisk.si repairs it", () => {
  const url = "https://voto.flisk.si/";
  const gap = (own, more = {}) => chromeGaps({ url, state: "ok", seen: { url, front: true, bare: false, header: "named", own: { header: true, footer: true, fills: false, ...own }, ...more } });
  assert.deepEqual(gap({}), []);
  const [line] = gap({ header: false, footer: false });
  assert.equal(line.host, "flisk.si");
  assert.match(line.text, /no header of its own .*bar\.heads.* and no footer .*bar\.foots/);
  const listed = byRepo([{ url, problems: [line] }], (h) => ({ "flisk.si": "flisk-sh/flisk.si" })[h])["flisk-sh/flisk.si"];
  assert.match(listed[0], /^Live site https:\/\/voto\.flisk\.si\/: for visitors, /);
  assert.deepEqual(counted(listed), []); // nothing is broken: it waits behind what is
  assert.deepEqual(gap({ footer: false, fills: true }), [], "an app that fills the window needs no footer");
  assert.deepEqual(gap({ header: false }, { bare: true }), []);
  assert.deepEqual(gap({ header: false }, { front: false }), []);
  assert.deepEqual(gap({ header: false }, { url: "https://login.flisk.si/" }), []);
  assert.deepEqual(gap({ header: false }, { header: "none" }), [], "a missing bar is a problem of its own");
});

test("the example address in a template's config is not a live site", () => {
  const owners = ownersOf([{ repo: "o/listing-template", urls: ["https://list.example.com", "https://a.example", "https://real.flisk.si"], cname: [], homepage: null }]);
  assert.deepEqual([...owners.keys()], ["real.flisk.si"]);
});
