// What visitors of our own sites ran into, for the list the cloud fixers read (docs/adr/0064). Flisk Analytics makes the issues from what people
// pressed and publishes them without a key: GET https://analytics.flisk.si/api/issues. Every field is checked against a fixed shape and the
// sentence is written here, so nobody can put words for an agent in it by pressing buttons.
const HOUR = 3_600_000;
export const URL_ISSUES = "https://analytics.flisk.si/api/issues";
export const MAX_PER_REPO = 3;
// A site whose repository is not called like its first name.
const REPO_OF = { "flisk.sh": "website", "flisk.si": "flisk.si", "tools.flisk.si": "flisk-tools", "inference.flisk.si": "flisk-inference", "readme.flisk.si": "readme-score", "diagram.flisk.si": "readme-diagram", "os.flisk.si": "fliskos" };

const SAY = {
  failed: (i) => `"${i.what}" was reported on ${i.path}`,
  button_goes_nowhere: (i) => `pressing "${i.what}" on ${i.path} opens the same page again`,
  pressed_again: (i) => `"${i.what}" on ${i.path} was pressed three times or more within two minutes`,
};
const count = (n) => Number.isInteger(n) && n > 0 && n < 1e6;
const usable = (i) => i && Object.hasOwn(SAY, i.code) && /^([a-z0-9-]+\.)?flisk\.(si|sh)$/.test(i.site) && /^[a-z0-9_-]{1,40}$/.test(i.what)
  && /^\/[a-z/*-]{0,119}$/.test(i.path) && count(i.people) && count(i.times) && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(i.last);

/** The repository of a site, when it is one of `names`; null when we do not know it. */
export function repoOf(site, names) {
  const name = REPO_OF[site] ?? site.replace(/\.flisk\.(si|sh)$/, "");
  return names.includes(name) ? name : null;
}

/**
 * { "<org>/<repo>": [line] }. `changed(repo)` answers when its default branch last changed. An issue last seen before that is left out: it may be
 * fixed, and the next visitor who meets it brings it back.
 */
export function issueLines(json, { org = "flisk-sh", names, changed, now = Date.now() }) {
  const out = {};
  if (!json || !(now - Date.parse(json.at) <= 24 * HOUR) || !Array.isArray(json.issues)) return out;
  for (const i of json.issues.filter(usable)) {
    if (i.people < 2 && i.times < 3) continue; // once can be a slip
    const repo = repoOf(i.site, names);
    if (!repo) continue;
    const key = `${org}/${repo}`;
    if ((out[key]?.length ?? 0) >= MAX_PER_REPO) continue;
    const at = Date.parse(changed(repo));
    if (!(Date.parse(i.last) > at)) continue;
    (out[key] ??= []).push(`Visitors of https://${i.site}: ${SAY[i.code](i)} (${i.people} people, ${i.times} times, last ${i.last}). Check it on the live site first; if it works there, change nothing.`);
  }
  return out;
}

/** The list from analytics, or null when it does not answer: the other lists must go out anyway. */
export async function readIssues(fetchFn = fetch) {
  try {
    const res = await fetchFn(URL_ISSUES, { headers: { "user-agent": "gel-visitor-issues/1.0 (+https://github.com/flisk-sh/gel)" }, signal: AbortSignal.timeout(20_000) });
    return res.ok ? await res.json() : null;
  } catch { return null; }
}
