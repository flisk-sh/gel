// Producer: the sitemaps of flisk.si and flisk.sh list every live Flisk site (ADR 0066). Which sites and which pages comes from the Site
// watch: flisk-sites.json on the `site-watch` branch. docs/batch-branch.md, lib/batch/plan.mjs for the interface.
import { LISTS_ALL, locsOf, plainMap } from "../sitemap.mjs";

export const TITLE = "chore(sitemap): list every live Flisk site";
const MAX_LIST = 49_000; // one sitemap holds 50,000 addresses, and flisk.sh adds its own pages to the list
const ENOUGH = 25; // fewer changed pages than this wait: each change is a deploy
const isFront = (u) => /^https:\/\/[^/]+\/$/.test(u);
const hostOf = (u) => new URL(u).host;

/** Pure: the lists of the watch, one per site with its front page first. One older than a day says nothing about now. */
export function liveSites(json, now = Date.now(), maxAgeMs = 24 * 3_600_000) {
  try { const d = JSON.parse(json); return now - Date.parse(d.at) <= maxAgeMs ? (d.sites ?? []).filter((l) => l.length) : []; } catch { return []; }
}

/** Pure: every address but those of `host`: the front page of each site, then the other pages. */
export function addresses(sites, host) {
  const lists = sites.filter(([front]) => hostOf(front) !== host).sort(([a], [b]) => (a < b ? -1 : 1));
  return [...new Set([...lists.map(([front]) => front), ...lists.flatMap((l) => l.slice(1))])].slice(0, MAX_LIST);
}

/** Pure: why the list in the repository stays, or null when it is time for a new one. */
export function stays(old, next) {
  const was = new Set(old), is = new Set(next);
  const gone = old.filter((u) => !is.has(u)), added = next.filter((u) => !was.has(u));
  if (next.filter(isFront).length < old.filter(isFront).length / 2) return "more than half of the sites are missing, so the watch is not believed";
  if ([...gone, ...added].some(isFront) || gone.length + added.length >= ENOUGH) return null;
  return gone.length + added.length ? `${gone.length + added.length} changed pages, fewer than ${ENOUGH}` : "every live site is listed";
}

export default {
  name: "every-site",
  title: TITLE,
  gelOnly: false,
  due: () => true,
  setup({ api, org }) {
    const { content, sha } = api(`repos/${org}/gel/contents/flisk-sites.json?ref=site-watch`);
    // GitHub leaves out the text of a file over 1 MB here, and gives it as a blob
    return liveSites(Buffer.from(content || api(`repos/${org}/gel/git/blobs/${sha}`).content, "base64").toString("utf8"));
  },
  plan({ repo, read, state }) {
    const [host, at] = Object.entries(LISTS_ALL).find(([, l]) => l.repo === repo.split("/")[1]) ?? [];
    if (!host) return { skip: "it does not list the other sites" };
    if (!state?.length) return { skip: "the Site watch has no fresh list" };
    const text = read(at.file);
    if (text == null) return { skip: `${at.file} is not there` };
    const xml = at.file.endsWith(".xml"), listed = xml ? locsOf(text) : JSON.parse(text);
    const own = listed.filter((u) => hostOf(u) === host), next = addresses(state, host);
    const why = stays(listed.filter((u) => hostOf(u) !== host), next);
    if (why) return { skip: why };
    const all = [...own, ...next];
    const notes = [`${next.filter(isFront).length} other sites and ${next.length} addresses`];
    return {
      files: [{ path: at.file, content: xml ? plainMap(all) : `${JSON.stringify(all, null, 2)}\n` }],
      body: `https://${host}/sitemap.xml lists every live Flisk site: the front page of each, then the pages of its own sitemap (flisk-sh/gel ADR 0066). GEL's Site watch opened them. The pages of ${host} itself are kept as they are.\n\n${notes.map((n) => `- ${n}`).join("\n")}`,
      label: "every-site", notes,
    };
  },
};
