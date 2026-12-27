#!/usr/bin/env node
// Fails when a live site is missing on the list of sites the cloud fixer may open (lib/fixer-sites.mjs, docs/adr/0077).
//   node scripts/fixer-sites.mjs hosts.json            prints what is missing, and ends with 1 when something is
//   node scripts/fixer-sites.mjs hosts.json --issue    raises or closes the issue, and ends with 0: a red run on main would send
//                                                      the fixer itself to "repair" the list
// hosts.json: { hosts: { "<host>": "<owner/repo>" } }, from scripts/site-watch.mjs --hosts. Kill switch: GEL_PAUSE=1.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { watchSites } from "../lib/fixer-sites.mjs";
import { ghBin } from "../lib/org-pr.mjs";

if (["1", "true", "on", "yes"].includes(String(process.env.GEL_PAUSE ?? "").toLowerCase())) { console.log("GEL_PAUSE is set: nothing to do"); process.exit(0); }
const [file] = process.argv.slice(2).filter((a) => !a.startsWith("--")), issue = process.argv.includes("--issue");
const gh = (a) => execFileSync(ghBin(), a, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 60_000 });
const { ok, lines } = watchSites({ live: JSON.parse(readFileSync(file, "utf8")).hosts, home: process.env.GITHUB_REPOSITORY ?? "flisk-sh/gel", gh: issue ? gh : null });
for (const l of lines) console.log(l);
if (!ok && !issue) process.exit(1);
