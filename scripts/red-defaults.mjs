#!/usr/bin/env node
// Writes the repositories of --org whose default branch has a failed check, with the failing names, as JSON on stdout.
// The cloud task "fix red default branches" reads it. A repository with an open claude/ `fix(` pull request is left out.
import { redRuns } from "../lib/red-defaults.mjs";
import { fleetGh } from "../lib/fleet-pr.mjs";

const { gh, api, firstLine, org, only } = fleetGh(process.argv.slice(2), () => Infinity);
const repos = JSON.parse(gh("api", "--paginate", `orgs/${org}/repos?per_page=100&type=all`, "--jq", "[.[]|select(.archived==false and .fork==false)|{name,private,branch:.default_branch}]").replace(/\]\s*\[/g, ","));
const red = [];
for (const r of repos.filter((x) => !only || only.includes(x.name))) {
  try {
    const runs = api(`repos/${org}/${r.name}/commits/${r.branch}/check-runs?per_page=100`).check_runs;
    const failing = redRuns(runs, { isPrivate: r.private });
    if (!failing.length) continue;
    const open = api(`repos/${org}/${r.name}/pulls?state=open&per_page=100`).filter((p) => p.head.ref.startsWith("claude/") && /^fix(\(|:)/.test(p.title));
    if (!open.length) red.push({ repo: `${org}/${r.name}`, branch: r.branch, private: r.private, failing });
  } catch (e) { console.error(`skip ${r.name} ${firstLine(e)}`); }
}
console.log(JSON.stringify({ at: new Date().toISOString(), red }, null, 2));
