// Does a product hold up? One public line a live site, for the levels (docs/adr/0102 and 0104). Who visits it is not in here: this repository
// is public, so Flisk Analytics adds the visitors behind the owner's sign-in and works out the level there.
import { BEST } from "./best-sites.mjs";
import { chase, STAGES } from "./stages.mjs";
import { SEO } from "./site-watch.mjs";

/** At most this part of the commits of 30 days, in percent, may have had a red run. */
export const MOST_RED = 10;
export const CILYTICS = "https://cilytics.flisk.si/data.json";

/** An experiment may take this long (docs/adr/0109). */
export const TRY_DAYS = 60;
const DAY = 86_400_000;
const later = (at) => new Date(Date.parse(at) + TRY_DAYS * DAY).toISOString().slice(0, 10);

/**
 * Pure: the last day of a try, as "2027-02-26". `asked` is "ends" in docs/gel.json, `was` the date in the file before. Without either it is 60 days from now. A date
 * that is no date, or further away than 60 days, is not taken: an experiment without an end is what this is against.
 */
export function endOf({ asked, was, at }) {
  const day = /^\d{4}-\d\d-\d\d$/.test(asked ?? "") && !Number.isNaN(Date.parse(asked)) && asked <= later(at) ? asked : null;
  return day ?? was ?? later(at);
}

const PATTERN = /^[a-z0-9*][a-z0-9._/*-]{2,79}$/, PAGE = /^\/[a-z0-9@._/*-]{2,79}$/;
/**
 * Pure: "finished" of docs/gel.json, or null when it says nothing usable (docs/adr/0110): { what, event: [names], click: [host/path], page: [/path] }, with * for any text.
 * Flisk Analytics puts these patterns in a query, so nothing but small letters, digits and . _ - / * passes, and at least three of them are not a star.
 */
export function finishedOf(f) {
  const list = (v, form = PATTERN) => (Array.isArray(v) ? v : []).filter((p) => typeof p === "string" && form.test(p) && p.replaceAll("*", "").length > (form === PAGE ? 1 : 2)).slice(0, 10);
  const event = list(f?.event), click = list(f?.click), page = list(f?.page, PAGE);
  if (!event.length && !click.length && !page.length) return null;
  return { what: String(f.what ?? "").replace(/\s+/g, " ").trim().slice(0, 80), event, click, ...(page.length && { page }) };
}

/** What a line of seoGaps or bestGaps names, without the advice behind it: "for visitors, it lacks …: a (x); b (y). Each …" → ["a", "b"]. */
export function lacks(text) {
  if (text.startsWith(SEO)) return text.slice(SEO.length + 2).split(". ")[0].split(", ");
  if (!text.startsWith(BEST)) return [];
  let depth = 0, plain = "";
  for (const c of text.slice(BEST.length + 2)) { if (c === "(") depth++; if (!depth) plain += c; if (c === ")") depth--; }
  return plain.split(". ")[0].split(";").map((s) => s.trim()).filter(Boolean);
}

const hostOf = (u) => { try { return new URL(u).host; } catch { return null; } };

/**
 * Pure: an old address of another product (docs/adr/0116): it sends a visitor, or names as its canonical address, another front page of the same repository.
 * It is one product under two names, so it has no stage of its own.
 */
export function oldAddress({ url, seen }, fronts, repoOf) {
  const host = hostOf(url);
  return [seen?.url, seen?.head?.canonical].map(hostOf).some((to) => to && to !== host && fronts.has(to) && repoOf(to) === repoOf(host));
}

/**
 * Pure: { at, stages, sites: { "<host>": { repo, holds, why, held, ends, finished, next, lacks, chase } } }. `stages` and `chase` are those of lib/stages.mjs. `visits` are the front pages of the Site watch with their problems, `repos` the
 * repositories of Cilytics' data.json. `holds` is null where nothing was measured: not proven is not the same as broken. `held` is the last time it
 * held up, kept from the file before, so that one bad day takes no level away. `ends` is when the try is over, for a product that is an experiment
 * then: which ones are is not known here. `finished` says how to count who got what they came for, and `next`, in the same form, the one step offered to them after it (docs/adr/0124). `config` gives a repository's docs/gel.json.
 */
export function siteHealth({ visits, repoOf, repos, before = {}, at, config = () => null }) {
  const by = new Map(repos.map((r) => [r.name, r]));
  const sites = {}, fronts = new Set(visits.map((v) => hostOf(v.url)));
  for (const v of visits) {
    const { host } = new URL(v.url), repo = repoOf(host);
    if (!repo || v.state === "skipped" || oldAddress(v, fronts, repoOf)) continue;
    const r = by.get(repo.split("/")[1]), red = r?.delivery?.changeFailureRate;
    const known = v.state !== "unknown" && r && typeof red === "number";
    const why = [
      v.state === "broken" && "the live site has a fault",
      r?.red > 0 && "the default branch is red",
      red > MOST_RED && `${red}% of the commits in 30 days had a red run`,
    ].filter(Boolean);
    const holds = why.length ? false : known ? true : null;
    const held = holds ? at : before.sites?.[host]?.held ?? null;
    // Behind a bot check nothing of the page can be seen. Where all else is well, Flisk Analytics takes real visitors as the proof that it works (docs/adr/0117).
    const behind = v.behind === true && !why.length && Boolean(r) && typeof red === "number";
    const s = { repo, holds, why, held, ...(behind && { behind }), ends: endOf({ asked: config(repo)?.ends, was: before.sites?.[host]?.ends, at }), finished: finishedOf(config(repo)?.finished), next: finishedOf(config(repo)?.next), lacks: (v.problems ?? []).flatMap((p) => (p.host === host ? lacks(p.text) : [])) };
    sites[host] = { ...s, chase: chase(s) };
  }
  return { at, stages: STAGES, sites };
}
