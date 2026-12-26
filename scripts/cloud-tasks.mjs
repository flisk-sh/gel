#!/usr/bin/env node
// Raises an issue for a claude.ai cloud task that missed its runs, and closes it once the task runs again (lib/cloud-tasks.mjs, docs/adr/0069).
//   node scripts/cloud-tasks.mjs [--apply]     without --apply it prints the state and writes nothing
// Not orgGh: with --apply that asks who is signed in, and the workflow's own token may not (403). Kill switch: GEL_PAUSE=1.
import { execFileSync } from "node:child_process";
import { lastRunOf, watchTasks } from "../lib/cloud-tasks.mjs";
import { ghBin } from "../lib/org-pr.mjs";

if (["1", "true", "on", "yes"].includes(String(process.env.GEL_PAUSE ?? "").toLowerCase())) { console.log("GEL_PAUSE is set: nothing to do"); process.exit(0); }
const apply = process.argv.includes("--apply"), home = process.env.GITHUB_REPOSITORY ?? "flisk-sh/gel";
const gh = (a) => execFileSync(ghBin(), a, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 60_000 });
const api = (path) => JSON.parse(gh(["api", path]));
const notFound = (e) => /404|Not Found/.test(String(e.stderr ?? e.message));
for (const line of watchTasks({ lastRun: (name) => lastRunOf(name, { api, home, notFound }), home, gh: apply ? gh : null })) console.log(line);
