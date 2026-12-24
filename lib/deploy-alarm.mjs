// A deploy that does not get through is the state of another repository, not a fault of scripts/safe-deploy.mjs. It gets one
// issue in flisk-sh/gel instead of a red run (flisk-sh/gel#592), and the issue closes itself once the deploy passes.
import { raise, resolve } from "./stuck.mjs";

const PREFIX = "GEL deploy stuck in ";
const SUFFIX = ": merged code is not live";
// the suffix ends the name: findIssue matches the start of a title, and "o/code" is the start of "o/code-x"
export const deployTitle = (repo) => `${PREFIX}${repo}${SUFFIX}`;
/** gel is public: its issues never name a private repository, so those share one alarm. */
export const PRIVATE = "a private repository";

/**
 * What the last finished run says: "stuck", "passing", or "unknown" (skipped, cancelled, no run yet, a run from before the rollout,
 * a run whose deploy had nothing to do). `outcome` is what the deploy's own job says (deployOutcome), null when it was not read.
 */
export const deployState = (run, why, outcome = null) => (why ? "stuck" : outcome ?? (run?.conclusion === "success" ? "passing" : "unknown"));

/**
 * Pure: what to do with the alarms. seen: [{ repo, isPrivate, states, why }], the repos this run read to the end, with one state
 * for each deploy GEL covers there. open: the repos with an open alarm. all: every repo in the org, or null when the run read
 * only some. An alarm closes on proof only: every covered deploy passed, or GEL covers none there any more.
 */
export function deployAlarms({ seen, open, all }) {
  const out = { raise: [], close: [] };
  const stuck = seen.filter((r) => r.why.length);
  for (const r of stuck.filter((x) => !x.isPrivate)) out.raise.push({ repo: r.repo, why: r.why });
  const hidden = stuck.filter((r) => r.isPrivate).length;
  if (hidden) out.raise.push({ repo: PRIVATE, why: [`the last deploy did not get through in ${hidden} private ${hidden === 1 ? "repository" : "repositories"}; the log of the run says which`] });
  const settled = (r) => r.states.every((s) => s === "passing");
  for (const repo of open) {
    if (out.raise.some((r) => r.repo === repo)) continue;
    if (repo === PRIVATE) {
      const list = seen.filter((r) => r.isPrivate);
      if (all && all.filter((r) => r.isPrivate).length === list.length && list.every(settled)) out.close.push({ repo, why: "No deploy in a private repository is stuck any more, so closing." });
      continue;
    }
    const r = seen.find((x) => x.repo === repo);
    if (r && settled(r)) out.close.push({ repo, why: r.states.length ? "The last deploy passed, so closing." : "GEL covers no deploy in this repository any more, so closing." });
    else if (!r && all && !all.some((x) => x.repo === repo)) out.close.push({ repo, why: "The repository is archived or gone, so closing." });
  }
  return out;
}

export const deployBody = (repo, why, runUrl) => [
  `Code merged in ${repo} is not live:`,
  "",
  ...why.map((w) => `- ${w}`),
  "",
  "Open the run, fix what stopped it in that repository and deploy again. Nothing is wrong with the job that found it.",
  "",
  `Opened by \`scripts/safe-deploy.mjs\` (the Ensure safe deploy workflow in flisk-sh/gel)${runUrl ? `, last in [this run](${runUrl})` : ""}. It closes itself once the deploy passes.`,
].join("\n");

/** The repos with an open alarm. */
export function openDeployAlarms(gh, home) {
  const list = JSON.parse(gh(["issue", "list", "-R", home, "--state", "open", "--search", `"${PREFIX.trim()}" in:title`, "--limit", "100", "--json", "title"]));
  return list.map((i) => i.title).filter((t) => t.startsWith(PREFIX) && t.endsWith(SUFFIX)).map((t) => t.slice(PREFIX.length, -SUFFIX.length));
}

/** Writes the alarms. Returns how many could not be written: that one is a fault of the job, because the stuck deploy would go unseen. */
export function writeDeployAlarms({ gh, home, plan, runUrl, log = console.log }) {
  let failed = 0;
  const attempt = (repo, write) => { try { log(write()); } catch (e) { failed++; log(`FAIL  alarm for ${repo}: ${String(e.stderr ?? e.message).split("\n")[0]}`); } };
  for (const { repo, why } of plan.raise) attempt(repo, () => `alarm ${repo} ${raise(gh, home, deployTitle(repo), deployBody(repo, why, runUrl))}`);
  for (const { repo, why } of plan.close) attempt(repo, () => (resolve(gh, home, deployTitle(repo), why) ? `clear ${repo} ${why}` : `clear ${repo} was closed already`));
  return failed;
}
