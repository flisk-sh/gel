// The fixers that write one known setting into a config file, and crawl-loop, which has the same shape. Each takes (root, findings, files) and returns
// { files, fixed, unresolved }, so `gel fix` runs, proves and refuses them like every other fixer.
import { fixCrawlLoop } from "./fix-crawl-loop.mjs";
import { fixDependabot } from "./fix-dependabot.mjs";
import { fixPackageMetadata } from "./fix-package-metadata.mjs";
import { fixRedundantNpm } from "./fix-redundant-npm.mjs";
import { fixTimeouts } from "./fix-timeouts.mjs";
import { fixWorkerLogs } from "./fix-worker-logs.mjs";

export const CONFIG_FIXERS = {
  "crawl-loop": fixCrawlLoop,
  "dependabot-config": fixDependabot,
  "package-metadata": fixPackageMetadata,
  "redundant-npm-install": fixRedundantNpm,
  "workflow-timeouts": fixTimeouts,
  "wrangler-observability": fixWorkerLogs,
};
