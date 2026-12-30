// The fixers that write one known setting into a config file, and the ones for code with the same shape (crawl-loop, event-key, file-url-path, path-outside, path-split). Each takes (root, findings, files) and returns
// { files, fixed, unresolved }, so `gel fix` runs, proves and refuses them like every other fixer.
import { fixCrawlLoop } from "./fix-crawl-loop.mjs";
import { fixDependabot } from "./fix-dependabot.mjs";
import { fixDependabotLockfile } from "./fix-dependabot-lockfile.mjs";
import { fixEventKey } from "./fix-event-key.mjs";
import { fixPathSplit } from "./fix-path-split.mjs";
import { fixFileUrlPath } from "./fix-file-url-path.mjs";
import { fixMainInput } from "./fix-main-input-autofocus.mjs";
import { fixMixedWords } from "./fix-mixed-words.mjs";
import { fixPackageMetadata } from "./fix-package-metadata.mjs";
import { fixPathOutside } from "./fix-path-outside.mjs";
import { fixRedundantNpm } from "./fix-redundant-npm.mjs";
import { fixStaleLockfile } from "./fix-stale-lockfile.mjs";
import { fixSecurityTxt } from "./fix-security-txt.mjs";
import { fixTimeouts } from "./fix-timeouts.mjs";
import { fixWorkerLogs } from "./fix-worker-logs.mjs";

export const CONFIG_FIXERS = {
  "crawl-loop": fixCrawlLoop,
  "dependabot-config": fixDependabot,
  "dependabot-lockfile": fixDependabotLockfile,
  "event-key": fixEventKey,
  "path-split": fixPathSplit,
  "file-url-path": fixFileUrlPath,
  "main-input-autofocus": fixMainInput,
  "mixed-words": fixMixedWords,
  "package-metadata": fixPackageMetadata,
  "path-outside": fixPathOutside,
  "redundant-npm-install": fixRedundantNpm,
  "stale-lockfile": fixStaleLockfile,
  "security-txt-expiry": fixSecurityTxt,
  "workflow-timeouts": fixTimeouts,
  "wrangler-observability": fixWorkerLogs,
};
