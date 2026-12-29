// What a public repository needs so that somebody else can find it and use it, and GEL can add by itself (docs/adr/0127):
// a licence file, topics, a description and a link to its site. No I/O, so tests can run every case. scripts/open-source.mjs reads and writes.
// CONTRIBUTING, SECURITY and the code of conduct are not here: GitHub shows the ones in the organisation's `.github`.
import { addKeys, licenseOf } from "./fix-package-metadata.mjs";
import { LEFT_OUT, REACH } from "./fixer-sites.mjs";
import { siteUrls } from "./safe-deploy.mjs";
import { isFlisk } from "./sitemap.mjs";

export const LICENCE_FILE = /^(?:licen[cs]e|copying|unlicense|notice)(?:[.-][\w.-]+)?$/i;
const json = (text) => { try { const v = JSON.parse(text ?? "null"); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; } catch { return {}; } };

/**
 * The licence change for one repository. root: the names in its root folder, pkg and gelJson: the text of package.json and
 * docs/gel.json or null, licence: the text of the licence to add.
 * Returns { skip: "why" } or { files: [{ path, content }], ask }. ask: nothing in the repository says this licence yet, so the
 * owner has to: a licence that somebody has used cannot be taken back.
 */
export function licencePlan({ root, pkg = null, gelJson = null, licence }) {
  const there = root.find((f) => LICENCE_FILE.test(f));
  if (there) return { skip: `has ${there}` };
  const cfg = json(gelJson);
  if (cfg.status === "archived") return { skip: "archived" };
  if ((cfg.repo_health?.inherit ?? []).some((s) => String(s).toUpperCase() === "LICENSE")) return { skip: "docs/gel.json says it needs no licence file" };
  const ours = licenseOf(licence);
  if (!ours) throw new Error("the licence to add has no title GEL knows");
  const said = json(pkg).license;
  if (said !== undefined && said !== ours) return { skip: `package.json says ${JSON.stringify(said)}, not ${ours}: a person adds that text` };
  const files = [{ path: "LICENSE", content: licence }];
  const next = pkg != null && said === undefined ? addKeys(pkg, { license: ours }) : null;
  if (next) files.push({ path: "package.json", content: next });
  return { files, ask: said === undefined };
}

// a file in the root, or a package it depends on -> the topic
const BY_FILE = [
  [/^wrangler\.(toml|jsonc?)$/, "cloudflare-workers"], [/^server\.json$/, "mcp-server"], [/^action\.ya?ml$/, "github-actions"], [/^tsconfig\.json$/, "typescript"],
  [/^Dockerfile$/, "docker"], [/^(docker-)?compose\.ya?ml$/, "docker-compose"], [/^Gemfile$/, "ruby"], [/^go\.mod$/, "go"], [/^Cargo\.toml$/, "rust"], [/^(pyproject\.toml|requirements\.txt)$/, "python"],
];
const BY_PACKAGE = { react: "react", vue: "vue", svelte: "svelte", next: "nextjs", astro: "astro", hono: "hono", vite: "vite", playwright: "playwright" };
const MAX_TOPICS = 10;

/** A word as GitHub takes a topic, or null: lower case letters, digits and hyphens, at most 50. */
export const topic = (word) => { const t = String(word).trim().toLowerCase().replace(/[\s_.]+/g, "-"); return /^[a-z0-9][a-z0-9-]{0,49}$/.test(t) ? t : null; };

/** Topics from what the repository itself says: its files, its packages and the keywords in package.json. */
export function topicsFrom({ root, pkg = null }) {
  const p = json(pkg);
  const deps = { ...p.dependencies, ...p.devDependencies };
  return [
    ...(Array.isArray(p.keywords) ? p.keywords : []),
    ...BY_FILE.filter(([re]) => root.some((f) => re.test(f))).map(([, t]) => t),
    ...Object.entries(BY_PACKAGE).filter(([name]) => Object.hasOwn(deps, name)).map(([, t]) => t),
  ].map(topic).filter(Boolean);
}

const plain = (s) => s.replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[*`]/g, "").replace(/\s+/g, " ").trim();

/** The first sentence of prose in a README, at most 200 characters, or null. */
export function firstSentence(readme) {
  let code = false;
  for (const line of String(readme ?? "").split("\n")) {
    if (/^\s*(```|~~~)/.test(line)) { code = !code; continue; }
    if (code || /^\s*([#>|<]|[-*+] |\d+\. |!\[|\[!\[)/.test(line)) continue;
    const text = plain(line);
    const end = /[.!?](?=\s|$)/.exec(text);
    const s = end ? text.slice(0, end.index + 1) : "";
    if (s.length >= 25 && s.length <= 200 && !/[<>]/.test(s)) return s; // with HTML in it, the next sentence is safer
  }
  return null;
}

/**
 * What to write in a repository's "About", only where it is empty: { topics?, description? }, or {}.
 * known: house/flisk/topics.json. What a person wrote there wins over what the files say.
 */
export function aboutPlan({ name, topics, description, root, pkg = null, readme = null, known }) {
  const own = Object.hasOwn(known.repos, name) ? known.repos[name] : {};
  const out = {};
  if (!topics.length) {
    const found = own.topics ?? topicsFrom({ root, pkg });
    // the organisation's own topic alone says nothing about this repository
    if (found.length) out.topics = [...new Set([...known.all, ...found])].slice(0, MAX_TOPICS);
  }
  if (!String(description ?? "").trim()) {
    const text = own.about ?? (plain(String(json(pkg).description ?? "")) || firstSentence(readme));
    if (text) out.description = text.slice(0, 350);
  }
  return out;
}

const LINK = /https?:\/\/[^\s<>()"']+/g;
const trimEnd = (s) => { let n = s.length; while (n && ".,;:!?".includes(s[n - 1])) n--; return s.slice(0, n); };
const parse = (u) => { try { return new URL(u); } catch { return null; } };
const isSite = (u) => /(?:^|\.)flisk\.(?:si|sh)$|\.github\.io$/.test(u.hostname) || (u.hostname === "github.com" && u.pathname.startsWith("/marketplace/"));
// the front page of Flisk and its docs: the Website of every template and example, and the site of none of them
const isShared = (u) => ["flisk.si", "flisk.sh"].includes(u.hostname);

/**
 * The address of the repository's own site, or null. The house list comes first (`"site": null` there: leave its links alone), then
 * the Website field, then the custom domain in its Wrangler config.
 */
export function siteOf({ name, homepage, wrangler = null, known }) {
  const own = Object.hasOwn(known.repos, name) ? known.repos[name] : {};
  if (own.site !== undefined) return own.site;
  const url = homepage?.trim() ? parse(homepage) : siteUrls(wrangler ?? "").map(parse).find((u) => u && isFlisk(u.hostname) && !Object.hasOwn(LEFT_OUT, u.hostname));
  if (!url || !isSite(url) || isShared(url)) return null;
  return url.href.replace(/^http:/, "https:").replace(/\/$/, "");
}

/**
 * Is there a site at url? r: { status, mitigated } of a plain request, status 0 when none came back. Cloudflare answers GitHub's
 * runners with a bot check on most of our sites. People pass it, so it counts for a host on the list of live sites and proves nothing for another.
 */
export function isLive(url, { status, mitigated = false }) {
  if (status >= 200 && status < 300) return true;
  return (mitigated || status === 403 || status === 429) && [...REACH, ...Object.keys(LEFT_OUT)].includes(parse(url)?.hostname);
}

/**
 * The site's link belongs in both places of "About": the Website field and the description. Returns { homepage?, description? } for
 * what lacks it. A Website that is there stays, and the link goes after the text, which stays as it is.
 * A description that already links to a site of ours keeps its own link.
 */
export function linkPlan({ site, homepage, description }) {
  if (!site) return {};
  const text = String(description ?? "").trim();
  const out = homepage?.trim() ? {} : { homepage: site };
  const linked = (text.match(LINK) ?? []).map((l) => parse(trimEnd(l))).some((u) => u && isSite(u));
  // "Live at x.flisk.si." gains the https:// that makes it a link, not a second address
  const bare = text.replace(/\.$/, ""), host = parse(site).hostname;
  const longer = site === `https://${host}` && bare.endsWith(` ${host}`) ? `${bare.slice(0, -host.length)}${site}` : `${text} ${site}`;
  if (text && !linked && longer.length <= 350) out.description = longer;
  return out;
}
