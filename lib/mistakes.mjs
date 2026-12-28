// The record of kinds of mistakes (docs/adr/0106). A fix names its kind and what keeps it away (house/flisk/mistake-kept); this counts the kinds over
// the merged fixes. One that came back while only a test of one case kept it away goes on the list of the cloud fixer.
import { FIX } from "../guards/repeat-fix/index.mjs";
import { STEPS, keptBy } from "../house/flisk/mistake-kept/index.mjs";

/** The start of a line of repeats(). It takes its turn after what is broken (UNFOUND in lib/red-defaults.mjs). */
export const REPEAT = "Mistake seen again: ";
export const DAYS = 90;
const OF_ITS_KIND = STEPS.indexOf("test of its kind"), RULE = STEPS.indexOf("rule");
// The fixer reads these words, so they come from our own people and apps only, and stay short.
const OURS = new Set(["OWNER", "MEMBER", "COLLABORATOR"]);
const MAX_KIND = 60;

/** Pure: pull requests from GitHub's search → [{ kind, step, what, repo, number, url, at }], the oldest first. */
export function fixesOf(items) {
  return items.flatMap((x) => {
    if (!FIX.test(x.title) || !(OURS.has(x.author_association) || x.user?.type === "Bot") || !x.pull_request?.merged_at) return [];
    const { mistake, step, what } = keptBy(x.body);
    if (!mistake || mistake.length > MAX_KIND || !step) return [];
    return [{ kind: mistake, step, what, repo: x.repository_url.split("/").slice(-2).join("/"), number: x.number, url: x.html_url, at: x.pull_request.merged_at }];
  }).sort((a, b) => a.at.localeCompare(b.at));
}

const byKey = (list, key) => { const m = new Map(); for (const x of list) m.set(key(x), [...(m.get(key(x)) ?? []), x]); return m; };
const strongest = (list) => list.reduce((a, b) => (STEPS.indexOf(b.step) > STEPS.indexOf(a.step) ? b : a));

/** Pure: the kinds, the most frequent first: [{ kind, fixes, repos, keeps }], where `keeps` is the strongest step any of its fixes took. */
export function kinds(fixes) {
  return [...byKey(fixes, (x) => x.kind)].map(([kind, list]) => {
    const best = strongest(list);
    return { kind, fixes: list.length, repos: [...new Set(list.map((x) => x.repo))], keeps: [best.step, best.what].filter(Boolean).join(" ") };
  }).sort((a, b) => b.fixes - a.fixes || a.kind.localeCompare(b.kind));
}

/**
 * Pure: repository → lines for the fixer. Seen in two repositories without a rule: `home` (GEL) needs a check. Seen twice in one repository with
 * tests of one case only: that repository needs a test of all of its kind. A stronger step in any fix since then takes the line away.
 */
export function repeats(fixes, home) {
  const out = {};
  const add = (repo, text) => (out[repo] ??= []).push(REPEAT + text);
  const seen = (list) => list.slice(-4).map((x) => x.url).join(", ");
  for (const [kind, list] of byKey(fixes, (x) => x.kind)) {
    if (STEPS.indexOf(strongest(list).step) >= RULE) continue;
    const repos = byKey(list, (x) => x.repo);
    if (repos.size > 1) {
      add(home, `${kind}, fixed ${list.length} times in ${repos.size} repositories (${seen(list)}). Read those fixes. Add a check that finds the code from before each of them and nothing after it, at the level report, or widen the check that should have found it. The pull request is a fix with the lines "Mistake: ${kind}" and "Keeps: rule <the check>"`);
      continue;
    }
    const [repo, here] = [...repos][0];
    if (here.length > 1 && STEPS.indexOf(strongest(here).step) < OF_ITS_KIND) {
      add(repo, `${kind}, fixed ${here.length} times here (${seen(here)}), each with a test of one case. Read those fixes. Write one test that goes over every place of this kind in the repository, and fix what it finds. The pull request is a fix with the lines "Mistake: ${kind}" and "Keeps: test of its kind"`);
    }
  }
  return out;
}

/** Pure: the part of red-defaults.md about them. */
export function kindsMarkdown(list) {
  if (!list.length) return "";
  return ["## Kinds of mistakes", "", `What the merged fixes of the last ${DAYS} days say about themselves ([why](https://github.com/flisk-sh/gel/blob/main/docs/adr/0106-a-mistake-seen-twice-goes-on-the-fix-list.md)).`, "",
    "| Kind | Fixes | Repositories | Kept away by |", "|---|---|---|---|",
    ...list.map((k) => `| ${k.kind} | ${k.fixes} | ${k.repos.join(", ")} | ${k.keeps.replaceAll("|", "\\|")} |`), ""].join("\n");
}
