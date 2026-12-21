#!/usr/bin/env node
// Dispatches each of this repo's scheduled workflows that GitHub skipped (lib/schedule-watchdog.mjs). Needs GH_TOKEN with
// actions: write and GITHUB_REPOSITORY. --dry-run lists them only. Kill switch: the repository variable GEL_PAUSE=1.
import { readdirSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { scheduled, overdue } from "../lib/schedule-watchdog.mjs";

const repo = process.env.GITHUB_REPOSITORY;
const dry = process.argv.includes("--dry-run");
const self = "schedule-watchdog.yml";
const gh = (...a) => execFileSync("gh", a, { encoding: "utf8" }); // NOSONAR S4036: the runner's gh, like every GEL workflow
const now = new Date();
let started = 0;
for (const f of readdirSync(".github/workflows").filter((n) => /\.ya?ml$/.test(n) && n !== self).sort()) {
  const w = scheduled(f, readFileSync(`.github/workflows/${f}`, "utf8"));
  if (!w) continue;
  let last = null;
  try {
    // a disabled workflow stays off; one that never ran is new or gated on purpose, so it is not started blind
    if (JSON.parse(gh("api", `repos/${repo}/actions/workflows/${f}`)).state !== "active") continue;
    last = JSON.parse(gh("api", `repos/${repo}/actions/workflows/${f}/runs?per_page=1`)).workflow_runs?.[0]?.created_at ?? null;
  } catch (e) { console.log(`- ${f}: cannot read runs (${e.message.split("\n")[0]})`); continue; }
  if (!last || !overdue(w.crons, last, now)) continue;
  console.log(`- ${f}: last run ${last ?? "never"}, due by ${w.crons.join(" | ")}: ${dry ? "would dispatch" : "dispatching"}`);
  if (!dry) { try { gh("workflow", "run", f, "--repo", repo); started++; } catch (e) { console.log(`  dispatch failed: ${e.message.split("\n")[0]}`); } }
}
console.log(`${started} overdue workflow(s) dispatched`);
