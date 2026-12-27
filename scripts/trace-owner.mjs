#!/usr/bin/env node
// Keeps one issue in gel with the Trace groups that only the owner can settle (docs/adr/0081), from the file that scripts/trace-watch.mjs wrote:
//   node scripts/trace-owner.mjs trace-watch.json [--apply]     without --apply it prints the text and writes nothing
// GH_TOKEN is the workflow's own token: the flisk-gel App may not write issues.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { raise, resolve } from "../lib/stuck.mjs";
import { OWNER_TITLE, ownerIssue } from "../lib/trace-proof.mjs";

const home = process.env.GITHUB_REPOSITORY || "flisk-sh/gel";
const gh = (args) => execFileSync("gh", args, { encoding: "utf8" }); // NOSONAR S4036: runs the gh the user has on PATH, like any CLI
const text = ownerIssue(JSON.parse(readFileSync(process.argv[2], "utf8")).groups ?? {});
console.log(text ?? "No Trace group needs the owner.");
if (process.argv.includes("--apply")) {
  if (text) console.log(raise(gh, home, OWNER_TITLE, text));
  else if (resolve(gh, home, OWNER_TITLE, "No error in Traces needs you any more.")) console.log("closed");
}
