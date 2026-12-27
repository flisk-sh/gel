// Which of our live sites the cloud fixer may open (docs/adr/0077). It repairs only what it can see, and its network setting on
// claude.ai is a list of hosts that only the owner changes. GitHub cannot read that setting, so REACH is a copy of it. The
// Site watch finds every live site, and scripts/fixer-sites.mjs raises an issue for one that is neither here nor left out for a reason.
import { raise, resolve } from "./stuck.mjs";

/** Our hosts the owner allowed. A host goes in only after the owner allowed it there: writing it here opens nothing. */
export const REACH = [
  "ads.flisk.si", "analytics.flisk.si", "bot.flisk.si", "browser.flisk.si", "build.flisk.si", "business.flisk.si", "chat.flisk.si",
  "cilytics.flisk.si", "citable.flisk.si", "code.flisk.si", "connectors.flisk.si", "control.flisk.si", "diagram.flisk.si",
  "fleet.flisk.si", "flisk.sh", "flisk.si", "founder.flisk.si", "games.flisk.si", "gardener.flisk.si", "gel.flisk.si", "grow.flisk.si",
  "helpdock.flisk.si", "host.flisk.si", "inference.flisk.si", "jobs.flisk.si", "learn.flisk.si", "library.flisk.si", "login.flisk.si",
  "maps.flisk.si", "os.flisk.si", "pages.flisk.si", "platform.flisk.si", "ranker.flisk.si", "readme.flisk.si", "run-my-agents.flisk.si",
  "search.flisk.si", "ship.flisk.si", "skills.flisk.si", "studio.flisk.si", "tools.flisk.si", "traces.flisk.si", "translate.flisk.si",
  "videos.flisk.si", "voto.flisk.si",
];

const ASKED = "not decided yet: found on 2026-12-27, and the owner is asked";
/** Our hosts the fixer does not open, each with the reason. */
export const LEFT_OUT = {
  "account.flisk.si": "shows nothing without signing in, and the fixer has no account",
  "app.flisk.si": "serves pages that visitors made, not a product of its own",
  "portal-template.flisk.si": "the address in a template's config, no site answers there",
  "publish.flisk.si": "takes in pages and puts them online, so a try leaves something public behind",
  "backtogreen.flisk.si": ASKED,
  "badges.flisk.si": ASKED,
  "brain.flisk.si": ASKED,
  "cmd.flisk.si": ASKED,
  "demo.flisk.si": ASKED,
  "eol-check.flisk.si": ASKED,
  "getcode.flisk.si": ASKED,
  "link-preview.flisk.si": ASKED,
  "mail-score.flisk.si": ASKED,
  "mcp.flisk.sh": "the old address of build.flisk.si, which the fixer may open: the same Worker answers both",
  "mcps.flisk.si": ASKED,
  "pin-check.flisk.si": ASKED,
  "practice.flisk.si": ASKED,
  "real-package.flisk.si": ASKED,
  "roadmap.flisk.si": ASKED,
  "template-launch.flisk.si": ASKED,
  "trends.flisk.si": ASKED,
  "websites.flisk.si": ASKED,
};

export const TITLE = "GEL loop: the fixer cannot open a live site";

/** Pure. live: { host: "owner/repo" } of every live site. missing: neither allowed nor left out. gone: listed here, and no live site any more. */
export function compare(live, { reach = REACH, leftOut = LEFT_OUT } = {}) {
  const known = new Set([...reach, ...Object.keys(leftOut)]);
  return {
    missing: Object.keys(live).filter((h) => !known.has(h)).sort((a, b) => a.localeCompare(b)).map((host) => ({ host, repo: live[host] })),
    gone: [...known].filter((h) => !Object.hasOwn(live, h)).sort((a, b) => a.localeCompare(b)),
  };
}

export const issueBody = (missing) => [
  "These sites are live, and the cloud task \"Flisk: fix red default branches\" may not open them. It cannot see a bug there, so it repairs none.", "",
  ...missing.map((m) => `- ${m.host} (${m.repo})`), "",
  "For each one, one of the two:", "",
  "- **The fixer should see it.** The owner adds the host to the allowed domains of the task's cloud environment on claude.ai. After that, and not before, it goes into `REACH` in lib/fixer-sites.mjs. An agent never adds it there to close this issue: that opens nothing and hides the gap.",
  "- **It should not.** It goes into `LEFT_OUT` in the same file, with the reason.", "",
  "This issue closes itself after the next Site watch. Why it exists: docs/adr/0077.",
].join("\n");

/** What to print. gh(args) writes the issue in `home`; null only reports. */
export function watchSites({ live, home, gh, lists }) {
  if (!Object.keys(live).length) throw new Error("no live site in the list: the Site watch found nothing, which proves nothing");
  const { missing, gone } = compare(live, lists);
  if (gh && missing.length) raise(gh, home, TITLE, issueBody(missing));
  if (gh && !missing.length) resolve(gh, home, TITLE, "Every live site is on one of the two lists.");
  return {
    ok: !missing.length,
    lines: [
      ...missing.map((m) => `missing ${m.host} (${m.repo}): the fixer may not open it, and no reason is written`),
      ...gone.map((h) => `gone    ${h}: listed in lib/fixer-sites.mjs, and no live site`),
      `${Object.keys(live).length} live sites, ${missing.length} missing on the fixer's list`,
    ],
  };
}
