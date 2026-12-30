// Every job GEL runs, and how its changes reach a repository (docs/adr/0039). The status page (lib/status.mjs) is made from this
// list, and tests/jobs.test.mjs fails when a workflow, a batch producer, a fixer or an org branch is missing here.
import { PRODUCERS } from "./batch/index.mjs";
import { FIXERS } from "./fixers.mjs";

// kind: change = opens pull requests, on-pr = works on pull requests that are open, watch = reads and reports, own = GEL's own
// repository, called = other repositories call it, so it has no runs of its own here.
export const WORKFLOWS = {
  "autofix.yml": { kind: "change", does: "runs the guard fixers, one pull request per fixer and repository" },
  "batch.yml": { kind: "change", does: "puts every pending org change of a repository in one pull request" },
  "bench-move.yml": { kind: "change", does: "moves a root bench/ folder to docs/bench/" },
  "bench-refresh.yml": { kind: "change", does: "fallback of the batch: fresh MCP measurements" },
  "ci-trim.yml": { kind: "change", does: "fallback of the batch: CI cuts" },
  "code-alerts.yml": { kind: "change", does: "CodeQL alerts no fixer covers, with GitHub's autofix" },
  "codeowners.yml": { kind: "change", does: "fallback of the batch: code owners" },
  "dependabot-alerts.yml": { kind: "change", does: "fallback of the batch: Dependabot alerts" },
  "deploy-event.yml": { kind: "change", does: "fallback of the batch: deploy again after a token change" },
  "deploy-workflow.yml": { kind: "change", does: "fallback of the batch: the shared deploy" },
  "ensure-endowment.yml": { kind: "change", does: "turns the endowment check on in the pilot repositories" },
  "flisk-files.yml": { kind: "change", does: "writes the example repositories' Dockerfiles again" },
  "found.yml": { kind: "change", does: "adds what Ranker found to the awesome lists, after a check" },
  "open-source.yml": { kind: "change", does: "adds a missing licence, and topics and a description where there are none" },
  "promote.yml": { kind: "change", does: "proposes which guard may block" },
  "safe-deploy.yml": { kind: "change", does: "fallback of the batch: roll back a broken deploy" },
  "board-agent.yml": { kind: "on-pr", does: "an agent works on an issue when someone presses assign" },
  "directory-sync.yml": { kind: "on-pr", does: "turns the Claude directory's findings into issues and fixes" },
  "merge-green.yml": { kind: "on-pr", does: "merges agent, Dependabot and org pull requests that are green" },
  "pr-conflicts.yml": { kind: "on-pr", does: "resolves conflicts on our own branches" },
  "contributor-merged.yml": { kind: "on-pr", does: "thanks a contributor after a merge" },
  "day-watch.yml": { kind: "watch", does: "runs every repository's tests as if it were a later day" },
  "fix-report.yml": { kind: "watch", does: "writes this page and the fixers' numbers" },
  "heartbeat.yml": { kind: "watch", does: "starts the merge job when GitHub's schedule is late" },
  "keep-report.yml": { kind: "watch", does: "each month, which checks may go" },
  "ledger.yml": { kind: "watch", does: "nothing: the ledger is switched off (ADR 0121)" },
  "menu-watch.yml": { kind: "watch", does: "opens the side menu of every site in a browser, signed in and out" },
  "needs-you.yml": { kind: "watch", does: "the morning list for the owner" },
  "nightly-coverage.yml": { kind: "watch", does: "starts the MCP autofix again where the night missed a repository" },
  "north-star-measure.yml": { kind: "watch", does: "measures GEL's own goal" },
  "open-issues.yml": { kind: "watch", does: "lists issues an agent can take" },
  "person-deletes-watch.yml": { kind: "watch", does: "alarm when many people's data is deleted" },
  "pr-causes.yml": { kind: "watch", does: "why pull requests got stuck, each week" },
  "quota-gate.yml": { kind: "watch", does: "bot check on a site whose traffic jumps" },
  "quota-watch.yml": { kind: "watch", does: "alarm before the Workers request limit" },
  "red-defaults.yml": { kind: "watch", does: "lists repositories whose main is red" },
  "ruleset-watch.yml": { kind: "watch", does: "checks that main still requires its checks" },
  "schedule-watchdog.yml": { kind: "watch", does: "starts scheduled jobs GitHub skipped, and watches the merge job" },
  "site-watch.yml": { kind: "watch", does: "opens every live site in a browser and checks its sitemap" },
  "trace-watch.yml": { kind: "watch", does: "turns error groups from Traces into reverts and fix-list entries" },
  "sonar-parity.yml": { kind: "watch", does: "SonarCloud rules GEL misses" },
  "startup-failures.yml": { kind: "watch", does: "alarm for workflows GitHub refused to start" },
  "auto-release.yml": { kind: "own", does: "releases GEL" },
  "ci.yml": { kind: "own", does: "tests GEL" },
  "dogfood.yml": { kind: "own", does: "runs the guards on GEL" },
  "flisk-ci.yml": { kind: "own", does: "dependency review and CodeQL for GEL" },
  "ledger-deploy.yml": { kind: "own", does: "deploys the ledger, which answers that it is switched off" },
  "meta-eval.yml": { kind: "own", does: "checks each night that the guards are still right" },
  "move-v1.yml": { kind: "own", does: "moves the v1 tag after a release" },
  "site-deploy.yml": { kind: "own", does: "deploys gel.flisk.si" },
  "dependabot-merge.yml": { kind: "called", does: "merges green Dependabot pull requests in the calling repository" },
  "endowment.yml": { kind: "called", does: "the endowment check" },
  "gel-fix.yml": { kind: "called", does: "fixes findings on a pull request" },
  "gel.yml": { kind: "called", does: "runs the guards" },
  "north-star.yml": { kind: "called", does: "measures a repository's goal" },
};

// A producer's own job, from before the batch: it opens this branch when the batch does not deliver the change.
const FALLBACK = {
  pin: ["gel/bump-pin", null], // its own job is gone (docs/adr/0036-one-job-moves-the-gel-pin.md); old pull requests may still be there
  "ci-trim": ["gel/ci-trim", "ci-trim.yml"],
  "deploy-event": ["gel/deploy-event", "deploy-event.yml"],
  "safe-deploy": ["gel/safe-deploy", "safe-deploy.yml"],
  "deploy-workflow": ["gel/deploy-workflow", "deploy-workflow.yml"],
  codeowners: ["gel/codeowners", "codeowners.yml"],
  "mcp-probe": ["gel/refresh-mcp-probe", "autofix.yml"],
  "bench-refresh": ["gel/bench-refresh", "bench-refresh.yml"],
  "dependabot-alerts": ["gel/dependabot-alert", "dependabot-alerts.yml"],
};

// Jobs with a pull request of their own that are neither a producer nor a guard fixer. person: a person merges.
const OTHER = [
  { name: "endowment", branch: "gel/endowment", workflow: "ensure-endowment.yml" },
  { name: "bench-move", branch: "gel/bench-move", workflow: "bench-move.yml" },
  { name: "flisk-files", branch: "gel/flisk-files", workflow: "flisk-files.yml" },
  { name: "found", branch: "gel/found", workflow: "found.yml" },
  { name: "found, drafts", branch: "gel/found-ask", workflow: "found.yml", person: true },
  { name: "open-source", branch: "gel/licence", workflow: "open-source.yml" },
  { name: "promote-mcp-server", branch: "gel/promote-mcp-server", workflow: "autofix.yml" },
  { name: "promote-guards", branch: "gel/promote-guards", workflow: "promote.yml", person: true },
  { name: "code-alerts, known kinds", branch: "gel/fix-alert-*", workflow: "code-alerts.yml" },
  { name: "code-alerts, drafts", branch: "gel/alert-*", workflow: "code-alerts.yml", person: true },
];

/** Everything that opens pull requests: { name, route: "batch"|"own", branch, workflow, person, producer?, deliveredBy? }. branch may end in *.
 * deliveredBy: a fixer with no job of its own, whose findings the batch producer of that name clears. */
export const CHANGES = [
  ...PRODUCERS.map((p) => ({ name: p.name, route: "batch", producer: p, branch: FALLBACK[p.name]?.[0] ?? null, workflow: "batch.yml", fallback: FALLBACK[p.name]?.[1] ?? null, person: false })),
  // third-party-hosts is a producer too: its fixer in the loop has no job of its own
  ...Object.entries(FIXERS).filter(([name]) => !PRODUCERS.some((p) => p.name === name)).map(([name, f]) => ({ name, route: "own", branch: `gel/fix-${name}`, workflow: f.producer ? "batch.yml" : "autofix.yml", person: !f.autoMerge, fixer: true, ...(f.producer && { deliveredBy: f.producer }) })),
  ...OTHER.map((o) => ({ route: "own", person: false, ...o })),
];

export const onBranch = (pattern, head) => (pattern?.endsWith("*") ? head.startsWith(pattern.slice(0, -1)) : pattern === head);
