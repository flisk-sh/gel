#!/usr/bin/env node
// Starts the merge job, the schedule watchdog, the ledger's job and the quota gate, then the next beat (ADR 0031). Needs GH_TOKEN with actions: write,
// GITHUB_REPOSITORY and GITHUB_RUN_ID. --dry-run starts nothing. Kill switch: the repository variable GEL_PAUSE=1.
import { execFileSync } from "node:child_process";
import { mergeDue, mayBeatAgain } from "../lib/heartbeat.mjs";

const repo = process.env.GITHUB_REPOSITORY;
const dry = process.argv.includes("--dry-run");
const gh = (...a) => execFileSync("gh", a, { encoding: "utf8" }); // NOSONAR S4036: the runner's gh, like every GEL workflow
const api = (path, jq = ".") => JSON.parse(gh("api", `repos/${repo}/actions/${path}`, "--jq", jq));
let failed = 0;
const start = (file) => {
  console.log(`- ${file}: ${dry ? "would dispatch" : "dispatching"}`);
  if (dry) return;
  try { gh("workflow", "run", file, "--repo", repo); } catch (e) { failed++; console.log(`  dispatch failed: ${e.message.split("\n")[0]}`); }
};

// each step stands alone: a failed read must not end the chain
try {
  if (mergeDue(api("workflows/merge-green.yml/runs?per_page=100", "[.workflow_runs[] | {event, conclusion, created_at}]"), new Date())) start("merge-green.yml");
} catch (e) { failed++; console.log(`- merge-green.yml: cannot read runs (${e.message.split("\n")[0]})`); }
start("schedule-watchdog.yml");
start("ledger.yml"); // GitHub does not tell it about the runs started here (docs/adr/0053)
start("quota-gate.yml"); // a scraper used 7,000 requests an hour, and GitHub ran the gate's own schedule once in four hours (docs/adr/0063)
if (mayBeatAgain(api(`runs/${process.env.GITHUB_RUN_ID}`).created_at, new Date())) start("heartbeat.yml");
else console.log("::warning::this run was not held: check the wait timer of the heartbeat environment. No next beat started.");
process.exitCode = failed ? 1 : 0;
