#!/usr/bin/env node
// Daily: for every public, non-archived repo in --org (default flisk-sh) that runs GEL, list the workflow runs of the last
// two days that ended as startup_failure (GitHub refused the workflow, no job ran) and raise one issue per repo in flisk-sh/gel
// (--home), titled "GEL workflow startup failure in <repo>". The issue closes itself once the workflow starts again, or after two
// days without a startup failure.
// Dry run unless --apply. --only a,b limits the repos. Writes with the workflow's own token (issues: write in flisk-sh/gel);
// public repos need only read. See lib/startup-failure.mjs for why nothing else catches this.
import { execFileSync } from "node:child_process";
import { startupFailures, startsAgain, alarmTitle, alarmBody } from "../lib/startup-failure.mjs";
import { raise, resolve } from "../lib/stuck.mjs";

const argv = process.argv.slice(2);
const opt = (k) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : undefined; };
const apply = argv.includes("--apply");
const org = opt("org") ?? "flisk-sh";
const home = opt("home") ?? "flisk-sh/gel";
const only = opt("only")?.split(",").filter(Boolean);

if (["1", "true", "on", "yes"].includes(String(process.env.GEL_PAUSE ?? "").toLowerCase())) { console.log("GEL_PAUSE is set: nothing to do"); process.exit(0); }

const gh = (...a) => execFileSync(process.env.GH_BIN || "gh", a, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 26 });
const ghArr = (a) => gh(...a);
const firstLine = (e) => String(e.stderr ?? e.message).split("\n")[0];

const since = new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString().slice(0, 10);
const repos = JSON.parse(gh("repo", "list", org, "--limit", "400", "--no-archived", "--visibility", "public", "--json", "name"))
  .map((r) => r.name).filter((n) => !only || only.includes(n));

const tally = { alarmed: 0, cleared: 0, clean: 0, fail: 0 };
for (const name of repos) {
  const repo = `${org}/${name}`;
  try {
    const runs = JSON.parse(gh("api", `repos/${repo}/actions/runs?status=startup_failure&per_page=100&created=>=${since}`)).workflow_runs ?? [];
    const groups = startupFailures(runs).filter((g) => {
      const { workflow_id: id, event } = g.latest;
      if (!id || !startsAgain(g, JSON.parse(gh("api", `repos/${repo}/actions/workflows/${id}/runs?event=${event}&status=completed&per_page=10`)).workflow_runs)) return true;
      console.log(`again ${repo} ${g.path ?? g.workflow} starts again since its last failure (${g.latest.created_at})`);
      return false;
    });
    if (groups.length) {
      tally.alarmed++;
      console.log(`alarm ${repo} ${groups.map((g) => `${g.path ?? g.workflow} x${g.count}`).join(", ")}`);
      if (apply) console.log(`      ${raise(ghArr, home, alarmTitle(repo), alarmBody(repo, groups))}`);
    } else if (apply && resolve(ghArr, home, alarmTitle(repo), "Every workflow GitHub refused here starts again, or had no startup failure in the last two days, so closing.")) {
      tally.cleared++; console.log(`clear ${repo}`);
    } else tally.clean++;
  } catch (e) { tally.fail++; console.log(`FAIL  ${repo} ${firstLine(e)}`); }
}
console.log(`\n${tally.alarmed} repos with startup failures, ${tally.cleared} alarms closed, ${tally.clean} clean, ${tally.fail} failed${apply ? "" : " (dry run, pass --apply)"}`);
if (tally.fail) process.exit(1);
