# What GEL is doing

Written 2026-12-27 20:24 UTC from GitHub, by `scripts/status.mjs`. Pull requests are the open ones, and those opened in the last 7 days.

**2 things need a fix, 1 waits for you, 11 stopped with 2424 findings left, 87 fine.** Problems are at the top of each table.

## Goes in the batch

One pull request per repository (`gel/batch`) carries all of these. 1071 opened, 878 of them with one change only.

| Change | State | Merged in a batch | Merged alone | Closed | Open | Last merge | Look at |
|---|---|---|---|---|---|---|---|
| `bench-refresh` | ✅ works | 8 | 57 | 0 | 0 | 12-24 19:23 |  |
| `ci-trim` | ✅ works | 6 | 95 | 2 | 0 | 12-27 08:33 |  |
| `codeowners` | ✅ works | 1 | 4 | 0 | 0 | 12-26 12:52 |  |
| `dependabot-alerts` | ✅ works | 1 | 16 | 1 | 0 | 12-27 02:43 |  |
| `deploy-workflow` | ✅ works | 0 | 14 | 1 | 0 | 12-21 17:13 |  |
| `every-site` | ✅ works | 3 | 0 | 0 | 0 | 12-26 22:41 |  |
| `icons` | ✅ works | 38 | 0 | 0 | 0 | 12-27 01:36 |  |
| `install-deps` | ✅ works | 18 | 0 | 0 | 0 | 12-26 13:58 |  |
| `mcp-probe` | ✅ works | 0 | 14 | 0 | 0 | 12-20 23:55 |  |
| `pin` | ✅ works | 857 | 660 | 58 | 0 | 12-27 19:22 |  |
| `portal-kit` | ✅ works | 6 | 0 | 0 | 0 | 12-27 19:44 |  |
| `principles` | ✅ works | 143 | 0 | 0 | 0 | 12-26 17:26 |  |
| `safe-deploy` | ✅ works | 5 | 53 | 4 | 0 | 12-24 19:42 |  |
| `service-jwt` | ✅ works | 11 | 0 | 0 | 0 | 12-24 20:36 |  |
| `shared-pages` | ✅ works | 30 | 0 | 0 | 0 | 12-25 07:30 |  |
| `site-chrome` | ✅ works | 37 | 0 | 0 | 0 | 12-24 00:23 |  |
| `sitemap` | ✅ works | 13 | 0 | 0 | 0 | 12-26 12:36 |  |
| `sync-retry` | ✅ works | 10 | 0 | 0 | 0 | 12-26 17:26 |  |
| `template-tags` | ✅ works | 3 | 0 | 0 | 0 | 12-27 19:19 |  |
| `third-party-hosts` | ✅ works | 9 | 0 | 6 | 0 | 12-22 22:38 |  |
| `deploy-event` | ⚪ nothing to do | 0 | 0 | 0 | 0 | - |  |

## Does not go in the batch

Each has a pull request of its own, so one that fails holds back nothing else and one revert undoes it.

| Change | State | Who merges | Findings left | Merged | Closed | Open | Last merge | Look at |
|---|---|---|---|---|---|---|---|---|
| `security-txt-expiry` | 🟡 waits for you | a person | 1 | 0 | 0 | 1 | - | [flisk-inference#261](https://redirect.github.com/flisk-sh/flisk-inference/pull/261) |
| `dependabot-config` | 🟠 stopped | GEL | 10 | 69 | 0 | 0 | 12-25 17:39 |  |
| `directory-policy` | 🟠 stopped | GEL | 1146 | 9 | 0 | 0 | 12-24 01:11 |  |
| `docker-hardening` | 🟠 stopped | GEL | 526 | 33 | 1 | 0 | 12-22 21:04 |  |
| `frozen-install` | 🟠 stopped | GEL | 22 | 4 | 3 | 0 | 12-20 23:42 |  |
| `html-sanitization` | 🟠 stopped | GEL | 173 | 28 | 1 | 0 | 12-22 00:00 |  |
| `install-ignore-scripts` | 🟠 stopped | GEL | 1 | 39 | 1 | 0 | 12-22 06:49 |  |
| `package-metadata` | 🟠 stopped | GEL | 424 | 42 | 0 | 0 | 12-25 01:28 |  |
| `privacy-page` | 🟠 stopped | GEL | 3 | 82 | 7 | 0 | 12-25 19:06 |  |
| `shell-install-scripts` | 🟠 stopped | GEL | 7 | 21 | 0 | 0 | 12-23 21:17 |  |
| `sonar-patterns` | 🟠 stopped | GEL | 111 | 29 | 0 | 0 | 12-24 16:24 |  |
| `wrangler-observability` | 🟠 stopped | GEL | 1 | 30 | 1 | 0 | 12-24 22:38 |  |
| `bench-move` | ✅ works | GEL | - | 29 | 0 | 0 | 12-21 10:26 |  |
| `code-alerts, drafts` | ✅ works | a person | - | 2 | 23 | 0 | 12-22 16:28 |  |
| `code-alerts, known kinds` | ✅ works | GEL | - | 13 | 2 | 0 | 12-24 16:01 |  |
| `crawl-trap` | ✅ works | a person | 0 | 1 | 0 | 0 | 12-25 20:37 |  |
| `curl-https-only` | ✅ works | GEL | 40 | 22 | 0 | 0 | 12-27 19:13 |  |
| `endowment` | ✅ works | GEL | - | 14 | 0 | 0 | 12-21 18:00 |  |
| `file-url-path` | ✅ works | GEL | 2 | 12 | 1 | 0 | 12-27 11:03 |  |
| `flisk-files` | ✅ works | GEL | - | 5 | 0 | 0 | 12-23 00:41 |  |
| `mcp-server` | ✅ works | GEL | 0 | 21 | 0 | 0 | 12-25 12:55 |  |
| `path-outside` | ✅ works | a person | 0 | 3 | 0 | 0 | 12-27 01:54 |  |
| `promote-mcp-server` | ✅ works | GEL | - | 3 | 0 | 0 | 12-27 20:20 |  |
| `redundant-npm-install` | ✅ works | GEL | 0 | 2 | 0 | 0 | 12-26 00:38 |  |
| `shared-files` | 🟢 waits for the batch | GEL | 1 | 0 | 0 | 0 | - |  |
| `stale-lockfile` | ✅ works | GEL | 0 | 1 | 0 | 0 | 12-27 11:34 |  |
| `vite-client-types` | ✅ works | GEL | 0 | 3 | 0 | 0 | 12-22 11:13 |  |
| `workflow-checkout-safety` | ✅ works | GEL | 0 | 1 | 0 | 0 | 12-20 19:56 |  |
| `workflow-global-install` | ✅ works | GEL | 0 | 16 | 0 | 0 | 12-22 11:57 |  |
| `workflow-job-permissions` | ✅ works | GEL | 0 | 17 | 0 | 0 | 12-23 21:09 |  |
| `workflow-pipe-to-shell` | ✅ works | GEL | 0 | 7 | 0 | 0 | 12-22 01:50 |  |
| `workflow-timeouts` | ✅ works | GEL | 0 | 27 | 0 | 0 | 12-23 23:34 |  |
| `crawl-loop` | ⚪ nothing to do | GEL | 0 | 0 | 1 | 0 | - |  |
| `pinned-actions` | ⚪ nothing to do | GEL | 0 | 0 | 0 | 0 | - |  |
| `promote-guards` | ⚪ nothing to do | a person | - | 0 | 0 | 0 | - |  |

## Jobs that open pull requests

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `autofix` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52162958540) | 12-27 19:55 | 12-27 19:55 | runs the guard fixers, one pull request per fixer and repository |
| `batch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52156251113) | 12-27 18:59 | 12-27 18:59 | puts every pending org change of a repository in one pull request |
| `bench-move` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52119547587) | 12-27 14:01 | 12-27 14:01 | moves a root bench/ folder to docs/bench/ |
| `bench-refresh` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51602603596) | 12-24 14:15 | 12-24 14:15 | fallback of the batch: fresh MCP measurements |
| `ci-trim` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52125220482) | 12-27 14:47 | 12-27 14:47 | fallback of the batch: CI cuts |
| `code-alerts` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52113839785) | 12-27 13:13 | 12-27 13:13 | CodeQL alerts no fixer covers, with GitHub's autofix |
| `codeowners` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52119011616) | 12-27 13:57 | 12-27 13:57 | fallback of the batch: code owners |
| `dependabot-alerts` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52149385019) | 12-27 18:03 | 12-27 18:03 | fallback of the batch: Dependabot alerts |
| `deploy-event` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52123984963) | 12-27 14:37 | 12-27 14:37 | fallback of the batch: deploy again after a token change |
| `deploy-workflow` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52130246586) | 12-27 15:28 | 12-27 15:28 | fallback of the batch: the shared deploy |
| `ensure-endowment` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52125267375) | 12-27 14:48 | 12-27 14:48 | turns the endowment check on in the pilot repositories |
| `flisk-files` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51210184311) | 12-23 00:38 | 12-23 00:38 | writes the example repositories' Dockerfiles again |
| `promote` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/50806058131) | 12-21 13:00 | 12-21 13:00 | proposes which guard may block |
| `safe-deploy` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52159066842) | 12-27 19:22 | 12-27 19:22 | fallback of the batch: roll back a broken deploy |

## Jobs that work on open pull requests

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `board-agent` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/46327804715) | 11-30 00:15 | 11-30 00:15 | an agent works on an issue when someone presses assign |
| `directory-sync` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/50549735616) | 12-19 22:46 | 12-19 22:46 | turns the Claude directory's findings into issues and fixes |
| `merge-green` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52165629476) | 12-27 20:17 | 12-27 20:17 | merges agent, Dependabot and org pull requests that are green |
| `pr-conflicts` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52165384483) | 12-27 20:15 | 12-27 20:15 | resolves conflicts on our own branches |
| `contributor-merged` | [⚪ nothing to do](https://github.com/flisk-sh/gel/actions/runs/52165385986) | 12-27 20:15 | - | thanks a contributor after a merge |

## Jobs that watch and report

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `fix-report` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52126470340) | 12-27 14:58 | 12-27 14:58 | writes this page and the fixers' numbers |
| `heartbeat` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52164524004) | 12-27 20:08 | 12-27 20:08 | starts the merge job when GitHub's schedule is late |
| `ledger` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52166368068) | 12-27 20:23 | 12-27 20:23 | tells the ledger what runs, and carries out its repairs |
| `needs-you` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52101105262) | 12-27 11:23 | 12-27 11:23 | the morning list for the owner |
| `nightly-coverage` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52163181829) | 12-27 19:57 | 12-27 19:57 | starts the MCP autofix again where the night missed a repository |
| `north-star-measure` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/50809160842) | 12-21 13:17 | 12-21 13:17 | measures GEL's own goal |
| `open-issues` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52162471393) | 12-27 19:50 | 12-27 19:50 | lists issues an agent can take |
| `person-deletes-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52163696188) | 12-27 20:01 | 12-27 20:01 | alarm when many people's data is deleted |
| `quota-gate` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52166370844) | 12-27 20:23 | 12-27 20:23 | bot check on a site whose traffic jumps |
| `quota-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52160895535) | 12-27 19:37 | 12-27 19:37 | alarm before the Workers request limit |
| `red-defaults` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52166052331) | 12-27 20:20 | 12-27 20:20 | lists repositories whose main is red |
| `ruleset-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52166202729) | 12-27 20:21 | 12-27 20:21 | checks that main still requires its checks |
| `schedule-watchdog` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52166365377) | 12-27 20:23 | 12-27 20:23 | starts scheduled jobs GitHub skipped, and watches the merge job |
| `site-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52157025116) | 12-27 19:05 | 12-27 19:05 | opens every live site in a browser and checks its sitemap |
| `sonar-parity` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52153894750) | 12-27 18:39 | 12-27 18:39 | SonarCloud rules GEL misses |
| `startup-failures` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52123793188) | 12-27 14:36 | 12-27 14:36 | alarm for workflows GitHub refused to start |
| `trace-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52156566658) | 12-27 19:02 | 12-27 19:02 | turns error groups from Traces into reverts and fix-list entries |
| `pr-causes` | ⚪ not run yet | - | - | why pull requests got stuck, each week |

## GEL's own repository

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `ci` | [🔴 failing](https://github.com/flisk-sh/gel/actions/runs/52165384513) | 12-27 20:15 | 12-27 20:04 | tests GEL |
| `site-deploy` | [🔴 failing](https://github.com/flisk-sh/gel/actions/runs/52165384869) | 12-27 20:15 | 12-27 20:04 | deploys gel.flisk.si |
| `auto-release` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52151576356) | 12-27 18:20 | 12-27 18:20 | releases GEL |
| `dogfood` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52165384624) | 12-27 20:15 | 12-27 20:15 | runs the guards on GEL |
| `flisk-ci` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52165384800) | 12-27 20:15 | 12-27 20:15 | dependency review and CodeQL for GEL |
| `ledger-deploy` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52103748022) | 12-27 11:46 | 12-27 11:46 | deploys the ledger |
| `meta-eval` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52094304837) | 12-27 10:22 | 12-27 10:22 | checks each night that the guards are still right |
| `move-v1` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52151629500) | 12-27 18:21 | 12-27 18:21 | moves the v1 tag after a release |

## The states

- **failing**: the job's last finished run failed. **late**: its schedule passed and it did not run. **never ran**: older than 8 days and no run, or the workflow is missing.
- **stuck**: a pull request is open for 24 hours or more, or has a conflict. **waits for you**: by design a person merges it.
- **delivers nothing**: the guard has findings, and the fixer opened no pull request.
- **waits for the batch**: the guard has findings, and this fixer has no pull request of its own. The next `pin` change brings the fix to each repository.
- **stopped**: the fixer merged what it could. Findings are left and nothing merged for 48 hours: the rest needs a person or a better rule.
- **works**: something merged. **started**: opened, not merged yet. **nothing to do**: no findings and no pull request.

What goes in the batch and why: [ADR 0039](https://github.com/flisk-sh/gel/blob/main/docs/adr/0039-what-goes-in-the-batch-and-one-page-that-shows-every-job.md). What each fixer found over 30 days: [fix-report.md](fix-report.md).
