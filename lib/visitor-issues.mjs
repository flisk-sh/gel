// What visitors of our own sites ran into, as a list the cloud fixer works from and Flisk Analytics shows (docs/adr/0064). Analytics finds the
// issues in what people pressed and publishes them without a key: GET https://analytics.flisk.si/api/issues. Every field has to match a fixed shape,
// so nobody can put words for an agent in the list by using a site. Pure; scripts/visitor-issues.mjs reads GitHub.
const HOUR = 3_600_000;
export const URL_ISSUES = "https://analytics.flisk.si/api/issues";
export const LOOKS = "visitor-looks"; // branch where the fixer writes down what it found when there was nothing to change
export const VERDICTS = ["works", "needs-owner", "unclear"];
// How often it must have happened. A button from the first person on: our sites have few visitors, and the fixer looks before it changes anything
// (docs/adr/0068). The weak kinds are only a question about the page: three visits. Analytics leaves the numbers out when they could point to
// one person: of what is older than a week, and of a page that one visit opened 7 times or more. It has counted then, so it is enough (docs/adr/0078).
const ENOUGH = {
  failed: (i) => i.people >= 1,
  button_goes_nowhere: (i) => i.people >= 1,
  pressed_again: (i) => i.people >= 1,
  page_again: (i) => i.people >= 3,
  looked_for_help: (i) => i.people >= 3,
};
// A page confuses somebody again nearly every day, also after a good look at it. So a look or a fix of these kinds rests them for this long.
const WEAK = ["page_again", "looked_for_help"];
const WEAK_RESTS_DAYS = 14;
// A site whose repository is not called like its first name.
const REPO_OF = { "flisk.sh": "website", "flisk.si": "flisk.si", "tools.flisk.si": "awesome-claude-skills", "inference.flisk.si": "flisk-inference", "readme.flisk.si": "readme-score", "diagram.flisk.si": "readme-diagram", "os.flisk.si": "fliskos" };

// Analytics can answer every request and still store nothing (docs/adr/0070). How long is too long follows the longest quiet time of the 7 days
// before: twice that, and two hours because `lastStored` can be that far behind. The two limits come from the 30 days before December 26, 2026.
const SILENT = { least: 10, most: 18 };
export const silentHours = (quiet) => (Number.isInteger(quiet) && quiet >= 0 ? Math.min(SILENT.most, Math.max(SILENT.least, 2 * quiet + 2)) : SILENT.most);
// A fix or a look rests the alarm only this long: every visit until then is lost.
const LOOK_AGAIN_HOURS = 6;
const HOURLY = /^\d{4}-\d\d-\d\dT\d\d:00:00Z$/;

/** The alarm that nothing is stored, as the first entry of the list, or none. An answer without `lastStored`, or with a time we cannot read, is no alarm. */
export function nothingStored(json, { org = "flisk-sh", pullsOf, lookOf, now = Date.now() }) {
  const last = json.lastStored;
  if (last !== null && !(HOURLY.test(last) && now - Date.parse(last) > silentHours(json.quietHours) * HOUR)) return [];
  // One id for each silence, so a fix of an earlier one does not count for this one. null: nothing in the 7 days that analytics reads.
  const id = (last ? Date.parse(last) / HOUR : 0).toString(16).padStart(12, "0");
  const rested = new Date(now - LOOK_AGAIN_HOURS * HOUR).toISOString();
  return [{ id, repo: `${org}/analytics`, site: "analytics.flisk.si", code: "nothing_stored", what: "", path: "/", people: 0, times: 0, last, ...statusOf({ id, last: rested }, pullsOf("analytics", id), lookOf(id), now) }];
}

const count = (n) => Number.isInteger(n) && n > 0 && n < 1e6;
const noNumbers = (i) => i.people === undefined && i.times === undefined;
const PATH = /^\/[a-z/*-]{0,119}$/;
export const usable = (i) => Boolean(i) && Object.hasOwn(ENOUGH, i.code) && /^[0-9a-f]{12}$/.test(i.id) && /^([a-z0-9-]+\.)?flisk\.(si|sh)$/.test(i.site)
  && (i.code === "page_again" ? i.what === "" : i.code === "looked_for_help" ? PATH.test(i.what) : /^[a-z0-9_-]{1,40}$/.test(i.what))
  && PATH.test(i.path) && (noNumbers(i) || (count(i.people) && count(i.times))) && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(i.last);

/** The public repository of a site, or null when we do not know it. `names`: the public repositories. */
export function repoOf(site, names) {
  const name = REPO_OF[site] ?? site.replace(/\.flisk\.(si|sh)$/, "");
  return names.includes(name) ? name : null;
}

/** The branch of a fix, `claude/<repo>-fix-visitor-<id>`: the way to find its pull request, also a month later. */
export const branchOf = (repo, id) => `claude/${repo}-fix-visitor-${id}`;

/** pulls: [{ state, merged_at, html_url, ref }] of the repository; look: { at, verdict } or null. */
export function statusOf(issue, pulls = [], look = null, now = Date.now()) {
  const rested = WEAK.includes(issue.code) ? new Date(now - WEAK_RESTS_DAYS * 24 * HOUR).toISOString() : null;
  const ends = (at) => at > issue.last || (rested !== null && at > rested);
  const ours = pulls.filter((p) => p.ref?.startsWith("claude/") && p.ref.endsWith(`-fix-visitor-${issue.id}`));
  const open = ours.find((p) => p.state === "open");
  if (open) return { status: "fixing", pr: open.html_url };
  const merged = ours.filter((p) => p.merged_at).sort((a, b) => b.merged_at.localeCompare(a.merged_at))[0];
  if (merged && ends(merged.merged_at)) return { status: "fixed", pr: merged.html_url };
  if (look && VERDICTS.includes(look.verdict) && ends(look.at)) return { status: "looked", verdict: look.verdict };
  // Seen again after a fix: the fix was not enough, and the fixer should read it first.
  return merged ? { status: "waiting", again: merged.html_url } : { status: "waiting" };
}

/** The file on the red-defaults branch: { at, fixer: { last, late }, issues: [{ id, repo, site, code, what, path, people, times, last, status, ... }] }, or null. */
export function listOf(json, { org = "flisk-sh", names, pullsOf, lookOf, fixer, now = Date.now() }) {
  if (!json || !(now - Date.parse(json.at) <= 24 * HOUR) || !Array.isArray(json.issues)) return null;
  const issues = nothingStored(json, { org, pullsOf, lookOf, now });
  for (const i of json.issues.filter(usable)) {
    const repo = (noNumbers(i) || ENOUGH[i.code](i)) && repoOf(i.site, names);
    if (!repo) continue;
    const { id, site, code, what, path, people, times, last } = i;
    issues.push({ id, repo: `${org}/${repo}`, site, code, what, path, ...(!noNumbers(i) && { people, times }), last, ...statusOf(i, pullsOf(repo, id), lookOf(id), now) });
  }
  return { at: new Date(now).toISOString(), ...(fixer && { fixer }), issues };
}
