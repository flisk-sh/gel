// Every producer scripts/batch.mjs runs, in the order it plans them: a later one sees the files an earlier one planned.
// Add a producer here and its title to GEL_ONLY_TITLES in lib/merge-green.mjs when it is gelOnly (tests/batch-merge.test.mjs).
import pin from "./pin.mjs";
import ciTrim from "./ci-trim.mjs";
import safeDeploy from "./safe-deploy.mjs";
import deployEvent from "./deploy-event.mjs";
import codeowners from "./codeowners.mjs";
import deployWorkflow from "./deploy-workflow.mjs";
import mcpProbe from "./mcp-probe.mjs";
import benchRefresh from "./bench-refresh.mjs";
import dependabotAlerts from "./dependabot-alerts.mjs";
import icons from "./icons.mjs";
import thirdPartyHosts from "./third-party-hosts.mjs";
import privacyServed from "./privacy-served.mjs";
import fliskSans from "./flisk-sans.mjs";

// ci-trim and deploy-event both edit deploy workflows; safe-deploy reads them after deploy-event so its rewrite sees the event
// deploy-workflow comes after safe-deploy (it moves a safe-deploy step to the shared deploy), and bench-refresh after
// mcp-probe (both write the probe file; the twice-weekly measurement wins)
export const PRODUCERS = [pin, ciTrim, deployEvent, safeDeploy, deployWorkflow, codeowners, mcpProbe, benchRefresh, dependabotAlerts, icons, privacyServed, thirdPartyHosts, fliskSans];
