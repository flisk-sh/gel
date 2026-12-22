#!/usr/bin/env node
// Twice an hour: did a service delete the data of many people? Keeps one issue in --home (default flisk-sh/gel) for the owner.
// Rules in lib/person-deletes.mjs. Dry run unless --apply. Needs GH_TOKEN (issues: write) and no other secret.
import { execFileSync } from "node:child_process";
import { address, body, manyIn, SERVICES, TITLE } from "../lib/person-deletes.mjs";
import { raise } from "../lib/stuck.mjs";

if (["1", "true", "on", "yes"].includes(String(process.env.GEL_PAUSE ?? "").toLowerCase())) { console.log("GEL_PAUSE is set: nothing to do"); process.exit(0); }
const argv = process.argv.slice(2);
const home = argv.includes("--home") ? argv[argv.indexOf("--home") + 1] : "flisk-sh/gel";
const gh = (a) => execFileSync("gh", a, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }); // NOSONAR S4036: the runner's gh, like every GEL workflow

async function ask(id) {
  for (let i = 0; i < 2; i++) {
    try {
      const said = manyIn(id, await (await fetch(address(id), { signal: AbortSignal.timeout(15_000) })).json());
      if (said !== null) return said;
    } catch { /* tried once more */ }
  }
  return null;
}

const said = await Promise.all(SERVICES.map(ask));
for (const [i, id] of SERVICES.entries()) {
  if (said[i] === null) console.log(`::warning::${id} does not say whether it deleted many people`);
  else console.log(`${id}: ${said[i] ? "many" : "fine"}`);
}
const many = SERVICES.filter((_, i) => said[i]);
if (many.length) {
  const text = body(many, new Date());
  console.log(text);
  if (argv.includes("--apply")) console.log(raise(gh, home, TITLE, text));
}
