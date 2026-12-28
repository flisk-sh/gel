// Does a product hold up? One public line a live site, for the levels (docs/adr/0102 and 0104). Who visits it is not in here: this repository
// is public, so Flisk Analytics adds the visitors behind the owner's sign-in and works out the level there.
import { BEST } from "./best-sites.mjs";
import { SEO } from "./site-watch.mjs";

/** At most this part of the commits of 30 days, in percent, may have had a red run. */
export const MOST_RED = 10;
export const CILYTICS = "https://cilytics.flisk.si/data.json";

/** What a line of seoGaps or bestGaps names, without the advice behind it: "for visitors, it lacks …: a (x); b (y). Each …" → ["a", "b"]. */
export function lacks(text) {
  if (text.startsWith(SEO)) return text.slice(SEO.length + 2).split(". ")[0].split(", ");
  if (!text.startsWith(BEST)) return [];
  let depth = 0, plain = "";
  for (const c of text.slice(BEST.length + 2)) { if (c === "(") depth++; if (!depth) plain += c; if (c === ")") depth--; }
  return plain.split(". ")[0].split(";").map((s) => s.trim()).filter(Boolean);
}

/**
 * Pure: { at, sites: { "<host>": { repo, holds, why, held, lacks } } }. `visits` are the front pages of the Site watch with their problems, `repos` the
 * repositories of Cilytics' data.json. `holds` is null where nothing was measured: not proven is not the same as broken. `held` is the last time it
 * held up, kept from the file before, so that one bad day takes no level away.
 */
export function siteHealth({ visits, repoOf, repos, before = {}, at }) {
  const by = new Map(repos.map((r) => [r.name, r]));
  const sites = {};
  for (const v of visits) {
    const { host } = new URL(v.url), repo = repoOf(host);
    if (!repo || v.state === "skipped") continue;
    const r = by.get(repo.split("/")[1]), red = r?.delivery?.changeFailureRate;
    const known = v.state !== "unknown" && r && typeof red === "number";
    const why = [
      v.state === "broken" && "the live site has a fault",
      r?.red > 0 && "the default branch is red",
      red > MOST_RED && `${red}% of the commits in 30 days had a red run`,
    ].filter(Boolean);
    const holds = why.length ? false : known ? true : null;
    const held = holds ? at : before.sites?.[host]?.held ?? null;
    sites[host] = { repo, holds, why, held, lacks: (v.problems ?? []).flatMap((p) => (p.host === host ? lacks(p.text) : [])) };
  }
  return { at, sites };
}
