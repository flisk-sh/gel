// Does a live page work for a visitor? A page can answer 200 with all its files and still show nothing: on 2026-12-23
// games.flisk.si stood empty because one extra ")" kept its app.js from parsing, with green tests and a green deploy.
// So each page is opened in Chrome and judged by what it did (ADR-0026). scripts/site-watch.mjs finds the sites.
import { openTab } from "./cdp.mjs";
import { isFlisk } from "./sitemap.mjs";

export const TITLE = "Live site";
// Our own visit counters must not count the watch, and a page has to work without them.
export const BLOCK = ["*://flisk.sh/a.js*", "*://analytics.flisk.si/*"];
// Serves the shared header, and holds the list of names it shows.
const BAR_HOST = "flisk.si";
const VIEW = { width: 1280, height: 900, mobile: false };

const host = (url) => { try { return new URL(url).host; } catch { return ""; } };
const oneLine = (s) => String(s ?? "").split("\n")[0].replace(/[|`<>@]/g, "").trim().slice(0, 160);

// A front page that sends visitors to another of our addresses moved there for good. A search engine takes 302, 303 and 307 as
// "away for now" and may keep the old address. A redirect to a sign-in is not a move.
const forNow = (url, events) => {
  const from = new URL(url);
  if (from.pathname !== "/") return null;
  const hop = events.find((r) => r.type === "Document" && r.redirectResponse?.url === url && [302, 303, 307].includes(r.redirectResponse.status));
  const to = hop && new URL(hop.request.url);
  if (!to || to.host === from.host || !isFlisk(from.host) || !isFlisk(to.host) || /(?:^(?:login|account|app)\.)|(?:\/(?:auth|login|oauth|signin|sign-in)\b)/.test(to.host + to.pathname)) return null;
  return `sends visitors to https://${to.host} with ${hop.redirectResponse.status}, a temporary redirect: answer 301 or 308`;
};

// Runs in the page. Is there anything to see where the content goes? Shadow roots count: innerText leaves them out.
export function look() {
  const seen = (el) => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return r.width > 1 && r.height > 1 && s.visibility !== "hidden" && s.display !== "none"; };
  const drawn = (node) => {
    for (const n of node.childNodes) {
      if (n.nodeType === 3) { if (n.textContent.trim() && (node.host || seen(node))) return true; continue; }
      if (n.nodeType !== 1 || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/.test(n.tagName)) continue;
      if (/^(IMG|CANVAS|SVG|VIDEO|IFRAME|INPUT|TEXTAREA|OBJECT)$/i.test(n.tagName) && seen(n)) return true;
      if (drawn(n) || (n.shadowRoot && drawn(n.shadowRoot))) return true;
    }
    return false;
  };
  const areas = [...document.querySelectorAll("main,[role=main],#root,#app")];
  const links = [...document.querySelectorAll("a[href]")].map((a) => String(a.href?.baseVal ?? a.href).split("#")[0]).filter((h) => h.startsWith(location.origin + "/") && !/\/(auth|api|login|logout|signin|signout|sign-in|sign-out|oauth|download)\b|\.\w{2,5}(\?|$)|\?/i.test(h));
  // The shared header (ADR-0042): "named" shows this site's name, "small" is the thin bar without one, "none" is no bar at all.
  const nav = document.querySelector("flisk-bar")?.shadowRoot?.querySelector("nav");
  const header = !nav ? "none" : nav.querySelector(".card .pn")?.textContent.trim() ? "named" : "small";
  const bare = document.documentElement.outerHTML.includes("gel:no-site-chrome");
  // The site's own part (ADR-0125): what a visitor can press in the row right under the bar, or a side menu, and a footer that leads to the privacy page.
  const under = document.querySelector("flisk-bar")?.getBoundingClientRect().bottom ?? 0;
  const row = [...document.querySelectorAll("a[href],button,input,select")].filter((e) => seen(e) && e.getBoundingClientRect().top < under + 60 && e.getBoundingClientRect().bottom > under).length;
  const own = {
    header: row > 1 || Boolean(document.querySelector("flisk-head,flisk-side,.astryx-side-nav")) || [...document.querySelectorAll("header,nav,aside")].some((e) => {
      const r = e.getBoundingClientRect();
      return seen(e) && r.top < under + 60 && r.bottom > under && e.querySelector("a[href],button,summary"); // one control is enough in an element that says what it is
    }),
    footer: Boolean(document.querySelector("flisk-footer,footer.foot")) || [...document.querySelectorAll("a[href*=privacy]")].some(seen),
    fills: document.documentElement.scrollHeight <= innerHeight + 4, // an app that fills the window has no place for a footer
  };
  // What a search engine reads of the page (seoGaps), after its scripts ran.
  const meta = (s) => document.querySelector(s)?.getAttribute("content")?.trim() ?? "";
  const head = {
    description: meta('meta[name="description" i]'), image: meta('meta[property="og:image"],meta[name="og:image"]'),
    canonical: document.querySelector('link[rel~="canonical" i]')?.href ?? "", lang: document.documentElement.lang.trim(),
    noindex: /noindex/i.test(meta('meta[name="robots" i]')),
  };
  return { header, bare, own, head, front: location.pathname === "/", empty: areas.length ? !areas.some(drawn) : !drawn(document.body), title: document.title, url: location.href, links: [...new Set(links)].filter((h) => h !== location.href.split("#")[0]) };
}

// WebGL drawn by the processor: a runner has no graphics card, and a map would throw there and nowhere else.
export const CHROME_ARGS = ["--enable-unsafe-swiftshader", "--use-gl=angle", "--use-angle=swiftshader", "--disable-features=MacAppCodeSignClone"];

/**
 * Pure: what DevTools saw of one page → { state: "ok" | "broken" | "unknown" | "skipped", problems: [{ host, text }] }.
 * `ours(host)` says whether a script on that host is Flisk's to fix; a third party's own errors are not reported.
 */
export function judge({ url, events, seen, error }, ours = (h) => h === host(url)) {
  const site = host(url);
  if (error) return { state: "broken", problems: [{ host: site, text: `does not open: ${oneLine(error)}` }] };
  const of = (method) => events.filter((e) => e.method === method).map((e) => e.params);
  const responses = of("Network.responseReceived");
  const page = responses.find((r) => r.type === "Document")?.response;
  if (!page) return { state: "unknown", problems: [] };
  const header = (name) => Object.entries(page.headers ?? {}).find(([k]) => k.toLowerCase() === name)?.[1];
  if (header("cf-mitigated")) return { state: "unknown", problems: [], behind: true }; // a bot check: people pass it, GEL does not try
  if (page.status === 429) return { state: "unknown", problems: [] };
  if (page.status === 503 && header("retry-after")) return { state: "skipped", problems: [] }; // a pause somebody announced
  if (page.status >= 500) return { state: "broken", problems: [{ host: site, text: `answers ${page.status}` }] };
  if (page.status !== 200 || !/html/.test(page.mimeType ?? "")) return { state: "skipped", problems: [] };

  const problems = [];
  const add = (h, text) => { if (ours(h) && !problems.some((p) => p.host === h && p.text === text)) problems.push({ host: h, text }); };
  const moved = forNow(url, of("Network.requestWillBeSent"));
  if (moved) add(site, moved);
  for (const { exceptionDetails: x } of of("Runtime.exceptionThrown")) {
    const script = x.url || x.stackTrace?.callFrames?.[0]?.url || url;
    add(host(script), `script error: ${oneLine(x.exception?.description ?? x.text)} (${new URL(script, url).pathname}:${x.lineNumber + 1})`);
  }
  const sent = new Map(of("Network.requestWillBeSent").map((r) => [r.requestId, r.request.url]));
  for (const { type, response } of responses) {
    if (/^(Script|Stylesheet)$/.test(type) && response.status >= 400 && response.status !== 429) add(host(response.url), `${new URL(response.url).pathname} answers ${response.status}`);
  }
  for (const f of of("Network.loadingFailed")) {
    if (!/^(Script|Stylesheet)$/.test(f.type) || f.canceled || f.blockedReason === "inspector") continue;
    const from = sent.get(f.requestId) ?? "";
    add(host(from), `${from ? new URL(from).pathname : "a file"} did not load: ${oneLine(f.blockedReason ?? f.errorText)}`);
  }
  if (seen?.empty) add(site, "the page is empty: nothing is drawn where its content goes");
  // A redirect to somewhere else is that page's matter. An inner page may be bare for a reason only its source gives, and the
  // site-chrome guard reads that source, so a missing bar counts on front pages only.
  if (seen?.header && host(seen.url) === site && !seen.bare) {
    if (seen.header === "small") add(BAR_HOST, `the shared header shows no name on ${site}: add this site to _data/catalog.yml (an item, or bar.sites) with its name, icon and one sentence, see docs/adr/0003`);
    if (seen.header === "none" && seen.front) add(site, "the front page has no Flisk header: add the script https://flisk.si/assets/bar.js to it, or write gel:no-site-chrome and the reason in the page");
  }
  return { state: problems.length ? "broken" : "ok", problems };
}

// A line of seoGaps. It takes its turn after what is broken (inTurn in lib/red-defaults.mjs).
export const SEO = "for search engines, its front page lacks";
const bareAddress = (u) => u.split(/[?#]/)[0].replace(/\/$/, "");

/**
 * Pure: what a front page that works still lacks to be found, as problems like judge's. One line a page, so it is one repair. A page that
 * says `noindex`, or that sends visitors to another host, is not judged.
 */
export function seoGaps({ url, state, seen }) {
  const site = host(url), head = seen?.head;
  if (state !== "ok" || !head || head.noindex || host(seen.url) !== site) return [];
  const own = head.canonical && bareAddress(head.canonical) === bareAddress(seen.url);
  const gaps = [
    !/flisk/i.test(seen.title ?? "") && "a <title> that names Flisk",
    !head.description && "a meta description",
    !own && "a canonical link to its own address",
    !head.lang && "<html lang>",
    !head.image && "og:image",
  ].filter(Boolean);
  if (!gaps.length) return [];
  return [{ host: site, text: `${SEO}: ${gaps.join(", ")}. Add them to the HTML the server sends. Where one page serves several addresses, give each its own canonical link, never one fixed tag` }];
}

/**
 * Pure: a front page that works and shows the shared bar only → a problem of flisk.si, one line a site (ADR-0125). The bar lists every
 * product, so without a row of its own a site shows no header a visitor would call one. One line in the catalog there repairs it.
 */
export function chromeGaps({ url, state, seen }) {
  const site = host(url), own = seen?.own;
  if (state !== "ok" || !own || seen.bare || !["named", "small"].includes(seen.header) || !seen.front || host(seen.url) !== site) return [];
  const gaps = [
    !own.header && "no header of its own under the shared bar (add the site with its name and 2 to 5 links to bar.heads)",
    !own.footer && !own.fills && "no footer that leads to the privacy page (add the site to bar.foots)",
  ].filter(Boolean);
  return gaps.length ? [{ host: BAR_HOST, text: `for visitors, its front page has ${gaps.join(" and ")} in _data/catalog.yml of flisk-sh/flisk.si, see docs/adr/0011 there. Open the page first: a site that draws its own part needs no entry, but the bar may cover it (that is the site's to fix)` }] : [];
}

/** Opens one page and judges it. A problem counts only when a second look sees it too, so a slow network is no alarm. */
export async function visit(browser, url, ours, { looks = 2, open = openTab } = {}) {
  let kept = null, seen;
  for (let i = 0; i < looks; i++) {
    let tab, error;
    try { tab = await open(browser, url, { ...VIEW, settleMs: 2000, block: BLOCK, enable: ["Runtime", "Network"] }); }
    catch (e) { error = e.message; }
    // The look failing is this script's fault or a page that moved on, not proof that the site is broken.
    try { seen = await tab?.evaluate(look); } catch (e) { seen = undefined; console.error(`look  ${url} ${oneLine(e.message)}`); }
    const events = tab ? browser.events.filter((e) => e.sessionId === tab.sessionId) : [];
    await tab?.close().catch(() => {});
    const result = judge({ url, events, seen, error }, ours);
    if (result.state !== "broken") return { ...result, seen };
    const same = kept ? result.problems.filter((p) => kept.some((k) => k.host === p.host && k.text === p.text)) : result.problems;
    if (!same.length) return { state: "ok", problems: [], seen };
    kept = same;
  }
  return { state: "broken", problems: kept, seen };
}

/** Pure: the visits as { "<repo>": ["Live site https://…: <problem>"] }, each problem under the repo that serves the faulty host. */
export function byRepo(visits, repoOf) {
  const out = {};
  for (const v of visits) for (const p of v.problems) {
    const repo = repoOf(p.host) ?? repoOf(host(v.url));
    if (!repo) continue;
    const text = `${TITLE} ${v.url}: ${p.text}`;
    if (!(out[repo] ??= []).includes(text)) out[repo].push(text);
  }
  return out;
}

/** The sites file as red-defaults.mjs reads it: a list older than a day says nothing about now. */
export function brokenSites(json, now = Date.now(), maxAgeMs = 24 * 3_600_000) {
  try { const d = JSON.parse(json); return now - Date.parse(d.at) <= maxAgeMs ? d.repos ?? {} : {}; } catch { return {}; }
}

/**
 * Pure: [{ repo, urls, cname, homepage }] → Map host → repo. A Wrangler config or a GitHub Pages CNAME says who serves a host. A
 * homepage may only point at another repository's site (dozens name flisk.si), so it counts when nothing better does.
 */
export function ownersOf(repos) {
  const owner = new Map();
  // a name reserved for examples (RFC 2606) is a template's placeholder, and no site answers there
  const claim = (h, repo) => { if (h && !/(^|\.)(example(\.(com|net|org))?|invalid|test)$/.test(h) && !owner.has(h)) owner.set(h, repo); };
  for (const r of repos) for (const u of r.urls) claim(host(u), r.repo);
  for (const r of repos) for (const h of r.cname) if (/^([a-z0-9-]+\.)*flisk\.(si|sh)$/.test(h)) claim(h, r.repo);
  for (const r of repos) claim(/^https:\/\/((?:[a-z0-9-]+\.)*flisk\.(?:si|sh))\/?$/.exec(r.homepage ?? "")?.[1], r.repo);
  return owner;
}
