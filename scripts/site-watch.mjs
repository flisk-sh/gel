#!/usr/bin/env node
// Opens every live site of the public repositories of --org (default flisk-sh) in headless Chrome and prints the broken ones as
// JSON: { at, checked, repos: { "<owner/repo>": ["Live site <url>: <problem>"] } }. Rules in lib/site-watch.mjs, reasons in ADR-0026.
// A site is a custom domain in a Wrangler config, the CNAME of a GitHub Pages site, or a repository homepage under flisk.si or flisk.sh, so a new one is watched
// with nobody adding it. --links N (default 2) also opens the first N pages each front page links to. --only a,b limits the
// repositories. It reads only: scripts/red-defaults.mjs hands the result to the fixers.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { withChrome } from "../lib/cdp.mjs";
import { ghBin } from "../lib/org-pr.mjs";
import { siteUrls } from "../lib/safe-deploy.mjs";
import { byRepo, CHROME_ARGS, ownersOf, visit } from "../lib/site-watch.mjs";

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
    const paths = (await gh("api", `${base}/git/trees/${r.defaultBranchRef.name}?recursive=1`, "--jq", ".tree[].path")).split("\n").filter((p) => (CONFIG.test(p) || PAGES.test(p)) && !NOT_LIVE.test(p));
    const urls = [], cname = [];
    for (const p of paths) {
      const text = await gh("api", `${base}/contents/${p}`, "-H", "Accept: application/vnd.github.raw");
      if (PAGES.test(p)) cname.push(text.trim()); else urls.push(...siteUrls(text));
    }
    return { urls, cname };
  } catch (e) { unread++; console.error(`skip  ${r.name} ${String(e.stderr ?? e.message).split("\n")[0]}`); return { urls: [], cname: [] }; }
});
const owner = ownersOf(repos.map((r, i) => ({ repo: `${org}/${r.name}`, homepage: r.homepageUrl, ...found[i] })));
const sites = [...owner].filter(([, repo]) => !only || only.includes(repo.split("/")[1])).map(([h]) => `https://${h}/`);
console.error(`${sites.length} live sites in ${repos.length} repositories`);

const ours = (h) => owner.has(h);
const templates = new Set(repos.filter((r) => r.isTemplate).map((r) => `${org}/${r.name}`));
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
  return [...fronts, ...(await pool(inner, 8, open))];
}, { limitMs: 15 * 60_000, args: CHROME_ARGS });

const count = (s) => visits.filter((v) => v.state === s).length;
console.error(`\n${visits.length} pages: ${count("ok")} work, ${count("broken")} broken, ${count("unknown")} could not be judged, ${count("skipped")} not a web page`);
console.log(JSON.stringify({ at: new Date().toISOString(), checked: visits.length, repos: byRepo(visits, (h) => owner.get(h)) }, null, 2));
// Nothing judged, or repositories unread, means the watch itself is broken: say so instead of publishing "all fine".
if (unread || (visits.length && !count("ok"))) process.exit(1);
