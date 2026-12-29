#!/usr/bin/env node
// Opens every live site of the public repositories of --org (default flisk-sh) in headless Chrome and prints the broken ones as
// JSON: { at, checked, repos: { "<owner/repo>": ["Live site <url>: <problem>"] }, sitemaps: { "<owner/repo>": { host, pages } } }. Rules in
// lib/site-watch.mjs, reasons in ADR-0026. It also checks each site's sitemap (lib/sitemap.mjs, ADR 0066): sitemaps are the lists the batch writes.
// A site is a custom domain in a Wrangler config, the CNAME of a GitHub Pages site, or a repository homepage under flisk.si or flisk.sh, so a new one is watched
// with nobody adding it. --links N (default 2) also opens the first N pages each front page links to. --only a,b limits the
// repositories. --previous <file> is the last result: a listed page it reported is looked at again. --sites <file> gets every live site with its pages,
// { at, sites: [[front page, ...pages]] }, for the sitemaps of flisk.si and flisk.sh (lib/batch/every-site.mjs). --hosts <file> gets every live site with its repository,
// for the list of sites the cloud fixer may open (lib/fixer-sites.mjs). --health <file> says of every live site whether it holds up (lib/site-health.mjs); the file
// that is there before the run keeps the last good day of each. It reads only: scripts/red-defaults.mjs hands the result to the fixers.
import { execFile } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { promisify } from "node:util";
import { bestGaps, NOWHERE, PHONE, sideways, waitsForClick } from "../lib/best-sites.mjs";
import { openTab, withChrome } from "../lib/cdp.mjs";
import { climb } from "../lib/stages.mjs";
import { CILYTICS, siteHealth, oldAddress } from "../lib/site-health.mjs";
import { ghBin } from "../lib/org-pr.mjs";
import { siteUrls } from "../lib/safe-deploy.mjs";
import { checkSitemap, locsOf, isFlisk, placeFor, PLACE_FILES, reportedPages, sitePages } from "../lib/sitemap.mjs";
import { BLOCK, byRepo, CHROME_ARGS, chromeGaps, ownersOf, seoGaps, visit } from "../lib/site-watch.mjs";

const argv = process.argv.slice(2);
const opt = (k) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : undefined; };
const org = opt("org") ?? "flisk-sh";
const only = opt("only")?.split(",").filter(Boolean);
const links = Number(opt("links") ?? 2);
if (["1", "true", "on", "yes"].includes(String(process.env.GEL_PAUSE ?? "").toLowerCase())) { console.error("GEL_PAUSE is set: nothing to do"); process.exit(0); }

const run = promisify(execFile);
const gh = async (...a) => (await run(ghBin(), a, { encoding: "utf8", maxBuffer: 1 << 26 })).stdout;
async function pool(items, size, fn) {
  const out = [];
  let next = 0;
  await Promise.all(Array.from({ length: size }, async () => { while (next < items.length) { const i = next++; out[i] = await fn(items[i]); } }));
  return out;
}

const CONFIG = /(^|\/)wrangler\.(toml|jsonc?)$/;
const PAGES = /^(docs\/)?CNAME$/; // the domain of a GitHub Pages site
const NOT_LIVE = /(^|\/)(node_modules|examples?|fixtures?|templates?|tests?|spikes|solutions)\//;
const repos = JSON.parse(await gh("repo", "list", org, "--limit", "400", "--no-archived", "--source", "--visibility", "public", "--json", "name,homepageUrl,isTemplate,defaultBranchRef")).filter((r) => r.defaultBranchRef?.name);
let unread = 0;
const found = await pool(repos, 12, async (r) => {
  const base = `repos/${org}/${r.name}`;
  try {
    const all = (await gh("api", `${base}/git/trees/${r.defaultBranchRef.name}?recursive=1`, "--jq", ".tree[].path")).split("\n");
    const paths = all.filter((p) => (CONFIG.test(p) || PAGES.test(p)) && !NOT_LIVE.test(p));
    const urls = [], cname = [];
    for (const p of paths) {
      const text = await gh("api", `${base}/contents/${p}`, "-H", "Accept: application/vnd.github.raw");
      if (PAGES.test(p)) cname.push(text.trim()); else urls.push(...siteUrls(text));
    }
    return { urls, cname, all };
  } catch (e) { unread++; console.error(`skip  ${r.name} ${String(e.stderr ?? e.message).split("\n")[0]}`); return { urls: [], cname: [], all: [] }; }
});
const owner = ownersOf(repos.map((r, i) => ({ repo: `${org}/${r.name}`, homepage: r.homepageUrl, ...found[i] })));
const sites = [...owner].filter(([, repo]) => !only || only.includes(repo.split("/")[1])).map(([h]) => `https://${h}/`);
console.error(`${sites.length} live sites in ${repos.length} repositories`);

// before a browser opens: the list does not depend on how a site answers. Not when a repository could not be read, because its sites would look gone
if (opt("hosts") && !unread) writeFileSync(opt("hosts"), JSON.stringify({ at: new Date().toISOString(), hosts: Object.fromEntries(owner) }));

const ours = (h) => owner.has(h);
const SIGN_IN = ["login.flisk.si", "account.flisk.si", "app.flisk.si"]; // nothing to find there without an account
const templates = new Set(repos.filter((r) => r.isTemplate).map((r) => `${org}/${r.name}`));
// A front page of ours that a stranger may use, and that showed itself (docs/adr/0101 and 0103).
const judged = (v) => { const { host, pathname } = new URL(v.url); return sites.includes(v.url) && pathname === "/" && isFlisk(host) && !SIGN_IN.includes(host) && !templates.has(owner.get(host)); };
const shown = (v) => v.state === "ok" && v.seen?.url && new URL(v.seen.url).host === new URL(v.url).host;
const phones = new Map();
const visits = await withChrome(async (browser) => {
  const open = async (u) => {
    const v = { url: u, ...(await visit(browser, u, ours)) };
    // A template's config names an address that need not exist.
    if (templates.has(owner.get(new URL(u).host)) && v.problems.some((p) => p.text.includes("ERR_NAME_NOT_RESOLVED"))) { v.state = "skipped"; v.problems = []; }
    // People copy a template for a site of their own, so its page does not carry our header (ADR-0042).
    if (templates.has(owner.get(new URL(u).host)) && v.problems.length && v.problems.every((p) => p.text.includes("has no Flisk header"))) { v.state = "ok"; v.problems = []; }
    console.error(`${v.state.padEnd(7)} ${u}${v.problems.map((p) => `\n        ${p.host}: ${p.text}`).join("")}`);
    return v;
  };
  const fronts = await pool(sites, 8, open);
  const inner = fronts.filter((v) => v.state === "ok").flatMap((v) => (v.seen?.links ?? []).slice(0, links));
  await pool(fronts.filter((v) => judged(v) && shown(v)), 8, async (v) => {
    let tab;
    try { tab = await openTab(browser, v.url, { ...PHONE, block: BLOCK }); phones.set(v.url, { phone: await tab.evaluate(sideways, PHONE.width), box: await tab.evaluate(waitsForClick) }); }
    catch (e) { console.error(`phone   ${v.url} not looked at: ${e.message.split("\n")[0]}`); } // not proof that the site is wrong
    finally { await tab?.close().catch(() => {}); }
  });
  return [...fronts, ...(await pool(inner, 8, open))];
}, { limitMs: 15 * 60_000, args: CHROME_ARGS });

// Sitemaps. A bot check that stops Chrome often lets a plain request pass, and checkSitemap leaves alone what it cannot read. A missing one is a file the batch adds; where no rule can place it, it joins the fix list.
const get = async (u) => {
  try {
    const r = await fetch(u, { signal: AbortSignal.timeout(20_000), headers: { "user-agent": "flisk-gel-site-watch", accept: "text/html,*/*;q=0.8" } });
    return { status: r.status, headers: Object.fromEntries(r.headers), text: await r.text(), url: r.url };
  } catch { return { status: 0, headers: {}, text: "", url: u }; }
};
const turn = Math.floor(Date.now() / (6 * 3_600_000));
let before = [];
try { before = reportedPages(readFileSync(opt("previous") ?? "/dev/null", "utf8")); } catch { /* the first run */ }
const sitemaps = {};
await pool(visits.filter((v) => v.state !== "broken" && sites.includes(v.url)), 8, async (v) => {
  const { host } = new URL(v.url), repo = owner.get(host);
  if (templates.has(repo)) return;
  try {
    const { problems, write } = await checkSitemap({ site: v.url, links: v.seen?.links, get, turn, before });
    if (write) {
      const i = repos.findIndex((r) => `${org}/${r.name}` === repo);
      const texts = new Map();
      for (const p of PLACE_FILES.filter((f) => found[i].all.includes(f))) texts.set(p, await gh("api", `repos/${repo}/contents/${p}`, "-H", "Accept: application/vnd.github.raw"));
      const { why } = placeFor((p) => texts.get(p) ?? null, found[i].all, host);
      if (why) problems.push(`needs a new sitemap.xml, and GEL cannot place it by rule (${why}): serve /sitemap.xml with the pages that answer 200 and may be indexed, and name it in robots.txt`);
      else sitemaps[repo] = { host, pages: write };
    }
    if (write || problems.length) console.error(`sitemap ${host}${write ? ` ${write.length} pages to list` : ""}${problems.map((p) => `\n        ${p}`).join("")}`);
    v.problems.push(...problems.map((text) => ({ host, text })));
  } catch (e) { console.error(`sitemap ${host} not checked: ${String(e.stderr ?? e.message).split("\n")[0]}`); } // one repository GitHub does not answer for must not lose the run
});

// What each front page lacks to be found (seoGaps). Only Flisk's own addresses, and none that shows nothing without an account.
const hosts = new Set(visits.map((v) => new URL(v.url).host));
for (const v of visits) {
  if (!judged(v) || oldAddress(v, hosts, (h) => owner.get(h))) continue; // an old address is not to be found (docs/adr/0116)
  const gaps = seoGaps(v);
  for (const g of gaps) console.error(`search  ${g.host}: ${g.text.split(". ")[0]}`); // the list itself is only in the run's summary
  v.problems.push(...gaps);
}

// A site that shows the shared bar and no header or footer of its own (chromeGaps, ADR 0125). A sign-in page is a page for visitors too.
for (const v of visits) {
  const { host, pathname } = new URL(v.url);
  if (!sites.includes(v.url) || pathname !== "/" || !isFlisk(host) || templates.has(owner.get(host))) continue;
  const gaps = chromeGaps(v);
  for (const g of gaps) console.error(`chrome  ${host}: ${g.text}`);
  v.problems.push(...gaps);
}

const COUNTED = /analytics\.flisk\.si\/a\.js/; // the tag of Flisk Analytics. Who counts nobody cannot count who finished (docs/adr/0103)
const countedSites = new Set();
// What our best sites have for a visitor and this one lacks (lib/best-sites.mjs, ADR 0103).
await pool(visits.filter((v) => judged(v) && shown(v)), 8, async (v) => {
  const { host } = new URL(v.url);
  const [home, nowhere] = await Promise.all([get(v.url), get(v.url + NOWHERE)]);
  if (COUNTED.test(home.text)) countedSites.add(host);
  const gaps = bestGaps({ host, home, nowhere, ...phones.get(v.url) });
  for (const g of gaps) console.error(`best    ${g.host}: ${g.text}`);
  v.problems.push(...gaps);
});

// Every live site with its pages. What cannot be read now keeps what flisk.si lists for it, so a bad minute takes no site out.
if (opt("sites")) {
  const map = await get("https://flisk.si/sitemap.xml");
  const listed = map.status === 200 ? locsOf(map.text) : [];
  const lists = await pool(sites.filter((s) => !templates.has(owner.get(new URL(s).host)) && !SIGN_IN.includes(new URL(s).host)), 8, (site) => sitePages({ site, get, kept: listed.filter((l) => l.startsWith(site)) }));
  const live = lists.filter((l) => l.length);
  console.error(`\n${live.length} sites with ${live.flat().length} pages for the sitemaps of flisk.si and flisk.sh`);
  if (map.status === 200) writeFileSync(opt("sites"), JSON.stringify({ at: new Date().toISOString(), sites: live }));
}

// Whether each product holds up, for the levels (docs/adr/0104). Without Cilytics' numbers the file of the run before stays.
if (opt("health") && !unread) {
  let repoList = null, was = {};
  try { repoList = JSON.parse((await get(CILYTICS)).text).repos; } catch { console.error("health  Cilytics did not answer: the last file stays"); }
  try { was = JSON.parse(readFileSync(opt("health"), "utf8")); } catch { /* the first run */ }
  const fronts = visits.filter((v) => sites.includes(v.url) && !templates.has(owner.get(new URL(v.url).host)) && !SIGN_IN.includes(new URL(v.url).host));
  if (Array.isArray(repoList)) {
    const configs = new Map(); // "ends" and "finished" of docs/gel.json (docs/adr/0109 and 0110)
    await Promise.all([...new Set(fronts.map((v) => owner.get(new URL(v.url).host)).filter(Boolean))].map(async (r) => {
      try { configs.set(r, JSON.parse(await gh("api", `repos/${r}/contents/docs/gel.json`, "-H", "Accept: application/vnd.github.raw+json"))); } catch { /* no such file: 60 days, and nothing counted as finished */ }
    }));
    const health = siteHealth({ visits: fronts, repoOf: (h) => owner.get(h), repos: repoList, before: was, at: new Date().toISOString(), config: (r) => configs.get(r) });
    writeFileSync(opt("health"), JSON.stringify(health, null, 1));
    const all = Object.values(health.sites);
    for (const v of fronts.filter((f) => countedSites.has(new URL(f.url).host))) { // not in the file above: it is about the stage, not about the page
      const { host } = new URL(v.url);
      if (health.sites[host]) v.problems.push(...climb(host, health.sites[host]));
    }
    console.error(`health  ${all.filter((s) => s.holds).length} of ${all.length} live sites hold up`);
    for (const [h, s] of Object.entries(health.sites)) if (!s.holds) console.error(`health  ${h}: ${s.why.join(", ") || "not measured"}`);
  }
}

const count = (s) => visits.filter((v) => v.state === s).length;
console.error(`\n${visits.length} pages: ${count("ok")} work, ${count("broken")} broken, ${count("unknown")} could not be judged, ${count("skipped")} not a web page`);
console.log(JSON.stringify({ at: new Date().toISOString(), checked: visits.length, repos: byRepo(visits, (h) => owner.get(h)), sitemaps }, null, 2));
// Nothing judged, or repositories unread, means the watch itself is broken: say so instead of publishing "all fine".
if (unread || (visits.length && !count("ok"))) process.exit(1);
