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
import siteChrome from "./site-chrome.mjs";
import thirdPartyHosts from "./third-party-hosts.mjs";
import sharedPages from "./shared-pages.mjs";
import sitemap from "./sitemap.mjs";
import everySite from "./every-site.mjs";
import principles from "./principles.mjs";
import serviceJwt from "./service-jwt.mjs";
import templateTags from "./template-tags.mjs";
import installDeps from "./install-deps.mjs";
import syncRetry from "./sync-retry.mjs";
import portalKit from "./portal-kit.mjs";
import menu from "./menu.mjs";
import gameList from "./game-list.mjs";
import toolList from "./tool-list.mjs";

// ci-trim and deploy-event both edit deploy workflows; safe-deploy reads them after deploy-event so its rewrite sees the event
// deploy-workflow comes after safe-deploy (it moves a safe-deploy step to the shared deploy), and bench-refresh after
// mcp-probe (both write the probe file; the twice-weekly measurement wins)
export const PRODUCERS = [pin, ciTrim, deployEvent, safeDeploy, deployWorkflow, codeowners, mcpProbe, benchRefresh, dependabotAlerts, icons, sharedPages, siteChrome, thirdPartyHosts, sitemap, everySite, principles, serviceJwt, templateTags, installDeps, syncRetry, portalKit, menu, gameList, toolList];
