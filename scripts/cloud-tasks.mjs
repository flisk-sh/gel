#!/usr/bin/env node
// Raises an issue for a claude.ai cloud task that missed its runs, and closes it once the task runs again (lib/cloud-tasks.mjs, docs/adr/0069).
//   node scripts/cloud-tasks.mjs [--apply]     without --apply it prints the state and writes nothing
import { lastRunOf, watchTasks } from "../lib/cloud-tasks.mjs";
import { orgGh } from "../lib/org-pr.mjs";

const { gh, api, notFound, org, apply } = orgGh(process.argv.slice(2), () => Infinity);
const home = `${org}/gel`;
for (const line of watchTasks({ lastRun: (name) => lastRunOf(name, { api, home, notFound }), home, gh: apply ? (a) => gh(...a) : null })) console.log(line);
