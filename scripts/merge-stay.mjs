#!/usr/bin/env node
// Prints how long this merge run stays, and for which repositories, as lines for $GITHUB_OUTPUT (mergeStay, lib/heartbeat.mjs).
// Needs GH_TOKEN, GITHUB_REPOSITORY and GITHUB_EVENT_NAME.
import { execFileSync } from "node:child_process";
import { mergeStay } from "../lib/heartbeat.mjs";

const event = process.env.GITHUB_EVENT_NAME;
let runs = [];
try {
  if (event === "workflow_run") runs = JSON.parse(execFileSync("gh", ["api", `repos/${process.env.GITHUB_REPOSITORY}/actions/workflows/merge-green.yml/runs?per_page=100`, "--jq", "[.workflow_runs[] | {event, conclusion, created_at}]"], { encoding: "utf8" })); // NOSONAR S4036: the runner's gh, like every GEL workflow
} catch (e) {
  // no list, no proof that a full run came: this one is full
  console.error(`cannot read the merge runs: gh ended with code ${Number(e.status)}`);
}
const { wait, waitFor } = mergeStay(event, runs, new Date());
console.log(`wait=${wait}\nwait_for=${waitFor}`);
