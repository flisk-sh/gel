// Run by .github/workflows/nightly-coverage.yml: re-run the MCP repos the last nightly did not reach,
// and keep one issue per repo open until it is reached.
//   node scripts/nightly-coverage.mjs [--dry-run]
// GH_TOKEN searches the org's code; ACTIONS_TOKEN (this repo, actions and issues write) reads runs, dispatches and files.
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { isPaused } from "../lib/brakes.mjs";
import { declaredMcpRepos, expectedSince, jobLog, jobRecord, plan, marker, missedTitle, MAX_ATTEMPTS } from "../lib/nightly-coverage.mjs";
import { findIssue, raise, resolve } from "../lib/stuck.mjs";

const dry = process.argv.includes("--dry-run");
const HOME = process.env.GITHUB_REPOSITORY || "flisk-sh/gel";
const sh = (cmd, a, o = {}) => execFileSync(cmd, a, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 27, ...o });
const home = (a) => sh("gh", a, { env: { ...process.env, GH_TOKEN: process.env.ACTIONS_TOKEN || process.env.GH_TOKEN } });
const log = (s) => { console.log(s); if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, s + "\n"); };

log(`## GEL nightly coverage${dry ? " (dry run)" : ""}`);
if (isPaused(process.env.GEL_PAUSE)) { log("Paused: GEL_PAUSE is set, nothing was done."); process.exit(0); }
const since = expectedSince(new Date());
const repos = declaredMcpRepos(sh);
const runs = JSON.parse(home(["run", "list", "-R", HOME, "--workflow", "autofix.yml", "--created", `>=${since.toISOString().slice(0, 19)}Z`, "--limit", "100", "--json", "databaseId,status"]));
const jobs = [];
for (const run of runs) {
  const found = JSON.parse(home(["api", `repos/${HOME}/actions/runs/${run.databaseId}/jobs?per_page=100`])).jobs;
  const job = found.find((j) => j.name === "mcp-server");
  // a run still waiting for its jobs may yet hold one
  if (!job && run.status !== "completed" && String(run.databaseId) !== process.env.GITHUB_RUN_ID) jobs.push({ status: run.status });
  const record = job && jobRecord(job, (id) => jobLog(home, HOME, id));
  if (record) jobs.push(record);
}
const alarms = Object.fromEntries(repos.map((repo) => {
  const open = findIssue(home, HOME, missedTitle(repo));
  return [repo, open ? JSON.parse(home(["issue", "view", String(open.number), "-R", HOME, "--json", "body"])).body : null];
}));

log(`Since ${since.toISOString()}: ${jobs.length} mcp-server jobs.`);
for (const { repo, action, attempt } of plan({ repos, jobs, alarms, since })) {
  log(`- ${repo}: ${action}`);
  if (dry) continue;
  if (action === "reached") resolve(home, HOME, missedTitle(repo), `Reached by the MCP autofix since ${since.toISOString()}.`);
  if (action === "still-missed") process.exitCode = 1; // a red run on main is what the CI fixer reads
  if (action !== "retry") continue;
  raise(home, HOME, missedTitle(repo), `${marker(since, attempt)}\nThe nightly GEL autofix due ${since.toISOString()} did not get to ${repo}. A run for it alone was started (attempt ${attempt} of ${MAX_ATTEMPTS}); this issue closes itself once a run reaches it.\n\nOpened by [scripts/nightly-coverage.mjs](https://github.com/flisk-sh/gel/blob/main/scripts/nightly-coverage.mjs).`);
  home(["workflow", "run", "autofix.yml", "-R", HOME, "-f", `repo=${repo}`, "-f", "fixer=mcp-server", "-f", "max=1"]);
}
