// The fixers that write one known setting into a config file. Each takes (root, findings, files) and returns
// { files, fixed, unresolved }, so `gel fix` runs, proves and refuses them like every other fixer.
import { fixDependabot } from "./fix-dependabot.mjs";
import { fixPackageMetadata } from "./fix-package-metadata.mjs";
import { fixTimeouts } from "./fix-timeouts.mjs";
import { fixWorkerLogs } from "./fix-worker-logs.mjs";

export const CONFIG_FIXERS = {
  "dependabot-config": fixDependabot,
  "package-metadata": fixPackageMetadata,
  "workflow-timeouts": fixTimeouts,
  "wrangler-observability": fixWorkerLogs,
};
