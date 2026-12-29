# What GEL is doing

Written 2026-12-29 21:00 UTC from GitHub, by `scripts/status.mjs`. Pull requests are the open ones, and those opened in the last 7 days.

**4 things need a fix, 0 wait for you, 6 stopped with 2341 findings left, 99 fine.** Problems are at the top of each table.

## Goes in the batch

One pull request per repository (`gel/batch`) carries all of these. 1301 opened, 992 of them with one change only.

| Change | State | Merged in a batch | Merged alone | Closed | Open | Last merge | Look at |
|---|---|---|---|---|---|---|---|
| `bench-refresh` | ✅ works | 12 | 64 | 0 | 0 | 12-28 17:17 |  |
| `ci-trim` | ✅ works | 6 | 21 | 2 | 0 | 12-27 08:33 |  |
| `codeowners` | ✅ works | 1 | 3 | 0 | 0 | 12-26 12:52 |  |
| `dependabot-alerts` | ✅ works | 2 | 3 | 0 | 0 | 12-29 20:52 |  |
| `every-site` | ✅ works | 7 | 0 | 0 | 0 | 12-29 08:00 |  |
| `icons` | ✅ works | 40 | 0 | 0 | 0 | 12-29 17:15 |  |
| `install-deps` | ✅ works | 18 | 0 | 0 | 0 | 12-26 13:58 |  |
| `menu` | ✅ works | 2 | 0 | 0 | 0 | 12-27 23:52 |  |
| `pin` | ✅ works | 1067 | 269 | 58 | 7 | 12-29 20:55 |  |
| `portal-kit` | ✅ works | 21 | 0 | 0 | 3 | 12-29 19:37 |  |
| `principles` | ✅ works | 246 | 0 | 0 | 4 | 12-29 19:59 |  |
| `safe-deploy` | ✅ works | 5 | 4 | 3 | 0 | 12-24 19:42 |  |
| `service-jwt` | ✅ works | 11 | 0 | 0 | 0 | 12-24 20:36 |  |
| `shared-pages` | ✅ works | 31 | 0 | 0 | 0 | 12-28 07:37 |  |
| `site-chrome` | ✅ works | 39 | 0 | 0 | 1 | 12-29 19:59 |  |
| `sitemap` | ✅ works | 14 | 0 | 0 | 1 | 12-29 01:42 |  |
| `sync-retry` | ✅ works | 10 | 0 | 0 | 0 | 12-26 17:26 |  |
| `template-tags` | ✅ works | 7 | 0 | 0 | 0 | 12-29 20:52 |  |
| `third-party-hosts` | ✅ works | 9 | 0 | 6 | 0 | 12-22 22:38 |  |
| `deploy-event` | ⚪ nothing to do | 0 | 0 | 0 | 0 | - |  |
| `deploy-workflow` | ⚪ nothing to do | 0 | 0 | 0 | 0 | - |  |
| `game-list` | ⚪ nothing to do | 0 | 0 | 0 | 0 | - |  |
| `mcp-probe` | ⚪ nothing to do | 0 | 0 | 0 | 0 | - |  |

## Does not go in the batch

Each has a pull request of its own, so one that fails holds back nothing else and one revert undoes it.

| Change | State | Who merges | Findings left | Merged | Closed | Open | Last merge | Look at |
|---|---|---|---|---|---|---|---|---|
| `frozen-install` | 🔴 delivers nothing | GEL | 18 | 0 | 0 | 0 | - |  |
| `html-sanitization` | 🔴 delivers nothing | GEL | 186 | 0 | 0 | 0 | - |  |
| `dependabot-config` | 🟠 stopped | GEL | 10 | 69 | 0 | 0 | 12-25 17:39 |  |
| `directory-policy` | 🟠 stopped | GEL | 1146 | 1 | 0 | 0 | 12-24 01:11 |  |
| `docker-hardening` | 🟠 stopped | GEL | 754 | 9 | 0 | 0 | 12-22 21:04 |  |
| `install-ignore-scripts` | 🟠 stopped | GEL | 1 | 2 | 0 | 0 | 12-22 00:05 |  |
| `package-metadata` | 🟠 stopped | GEL | 423 | 42 | 0 | 0 | 12-25 01:28 |  |
| `shell-install-scripts` | 🟠 stopped | GEL | 7 | 3 | 0 | 0 | 12-23 21:17 |  |
| `code-alerts, drafts` | ✅ works | a person | - | 2 | 24 | 0 | 12-22 16:28 |  |
| `code-alerts, known kinds` | ✅ works | GEL | - | 13 | 2 | 0 | 12-24 16:01 |  |
| `crawl-trap` | ✅ works | a person | 0 | 1 | 0 | 0 | 12-25 20:37 |  |
| `curl-https-only` | ✅ works | GEL | 40 | 10 | 0 | 0 | 12-28 15:28 |  |
| `file-url-path` | ✅ works | GEL | 2 | 13 | 1 | 0 | 12-28 06:21 |  |
| `flisk-files` | ✅ works | GEL | - | 9 | 0 | 0 | 12-28 06:00 |  |
| `mcp-server` | ✅ works | GEL | 0 | 2 | 0 | 0 | 12-28 13:31 |  |
| `path-outside` | ✅ works | a person | 0 | 3 | 0 | 0 | 12-27 01:54 |  |
| `privacy-page` | ✅ works | GEL | 1 | 65 | 7 | 1 | 12-28 14:17 |  |
| `promote-mcp-server` | ✅ works | GEL | - | 17 | 0 | 0 | 12-28 21:56 |  |
| `redundant-npm-install` | ✅ works | GEL | 0 | 2 | 0 | 0 | 12-26 00:38 |  |
| `security-txt-expiry` | ✅ works | a person | 0 | 2 | 0 | 0 | 12-28 13:12 |  |
| `shared-files` | 🟢 waits for the batch | GEL | 5 | 0 | 0 | 0 | - |  |
| `sonar-patterns` | ✅ works | GEL | 116 | 30 | 0 | 0 | 12-28 01:21 |  |
| `stale-lockfile` | ✅ works | GEL | 0 | 1 | 0 | 0 | 12-27 11:34 |  |
| `vite-client-types` | ✅ works | GEL | 0 | 2 | 0 | 0 | 12-27 23:28 |  |
| `workflow-global-install` | ✅ works | GEL | 0 | 16 | 0 | 0 | 12-22 11:57 |  |
| `workflow-job-permissions` | ✅ works | GEL | 0 | 2 | 0 | 0 | 12-23 21:09 |  |
| `workflow-pipe-to-shell` | ✅ works | GEL | 0 | 7 | 0 | 0 | 12-22 01:50 |  |
| `workflow-timeouts` | ✅ works | GEL | 0 | 27 | 0 | 0 | 12-23 23:34 |  |
| `wrangler-observability` | ✅ works | GEL | 2 | 31 | 1 | 0 | 12-29 00:37 |  |
| `bench-move` | ⚪ nothing to do | GEL | - | 0 | 0 | 0 | - |  |
| `crawl-loop` | ⚪ nothing to do | GEL | 0 | 0 | 1 | 0 | - |  |
| `dependabot-lockfile` | ⚪ nothing to do | GEL | 0 | 0 | 0 | 0 | - |  |
| `endowment` | ⚪ nothing to do | GEL | - | 0 | 0 | 0 | - |  |
| `open-source` | ⚪ nothing to do | GEL | - | 0 | 0 | 0 | - |  |
| `pinned-actions` | ⚪ nothing to do | GEL | 0 | 0 | 0 | 0 | - |  |
| `promote-guards` | ⚪ nothing to do | a person | - | 0 | 0 | 0 | - |  |
| `workflow-checkout-safety` | ⚪ nothing to do | GEL | 0 | 0 | 0 | 0 | - |  |

## Jobs that open pull requests

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `autofix` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52601181763) | 12-29 19:54 | 12-29 19:54 | runs the guard fixers, one pull request per fixer and repository |
| `batch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52605157980) | 12-29 20:16 | 12-29 20:16 | puts every pending org change of a repository in one pull request |
| `bench-move` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52552628169) | 12-29 15:28 | 12-29 15:28 | moves a root bench/ folder to docs/bench/ |
| `bench-refresh` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52344203205) | 12-28 17:08 | 12-28 17:08 | fallback of the batch: fresh MCP measurements |
| `ci-trim` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52558047183) | 12-29 15:57 | 12-29 15:57 | fallback of the batch: CI cuts |
| `code-alerts` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52546984750) | 12-29 14:58 | 12-29 14:58 | CodeQL alerts no fixer covers, with GitHub's autofix |
| `codeowners` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52552219759) | 12-29 15:26 | 12-29 15:26 | fallback of the batch: code owners |
| `dependabot-alerts` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52611603604) | 12-29 20:53 | 12-29 20:53 | fallback of the batch: Dependabot alerts |
| `deploy-event` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52556625121) | 12-29 15:49 | 12-29 15:49 | fallback of the batch: deploy again after a token change |
| `deploy-workflow` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52565804414) | 12-29 16:38 | 12-29 16:38 | fallback of the batch: the shared deploy |
| `ensure-endowment` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52609731258) | 12-29 20:42 | 12-29 20:42 | turns the endowment check on in the pilot repositories |
| `flisk-files` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52316959901) | 12-28 14:37 | 12-28 14:37 | writes the example repositories' Dockerfiles again |
| `open-source` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52612623900) | 12-29 20:59 | 12-29 20:59 | adds a missing licence, and topics and a description where there are none |
| `promote` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52313958302) | 12-28 14:20 | 12-28 14:20 | proposes which guard may block |
| `safe-deploy` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52607346824) | 12-29 20:29 | 12-29 20:29 | fallback of the batch: roll back a broken deploy |

## Jobs that work on open pull requests

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `board-agent` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/46327804715) | 11-30 00:15 | 11-30 00:15 | an agent works on an issue when someone presses assign |
| `directory-sync` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52305088038) | 12-28 13:29 | 12-28 13:29 | turns the Claude directory's findings into issues and fixes |
| `merge-green` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52605055231) | 12-29 20:16 | 12-29 20:16 | merges agent, Dependabot and org pull requests that are green |
| `pr-conflicts` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52611895433) | 12-29 20:55 | 12-29 20:55 | resolves conflicts on our own branches |
| `contributor-merged` | [⚪ nothing to do](https://github.com/flisk-sh/gel/actions/runs/52612619621) | 12-29 20:59 | - | thanks a contributor after a merge |

## Jobs that watch and report

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `ledger` | [🔴 failing](https://github.com/flisk-sh/gel/actions/runs/52301968444) 4 times in a row | 12-28 13:10 | 12-28 12:56 | nothing: the ledger is switched off (ADR 0121) |
| `day-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52509122219) | 12-29 11:17 | 12-29 11:17 | runs every repository's tests as if it were a later day |
| `fix-report` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52607813037) | 12-29 20:31 | 12-29 20:31 | writes this page and the fixers' numbers |
| `heartbeat` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52609058096) | 12-29 20:38 | 12-29 20:38 | starts the merge job when GitHub's schedule is late |
| `menu-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52527151836) | 12-29 13:07 | 12-29 13:07 | opens the side menu of every site in a browser, signed in and out |
| `needs-you` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52525504253) | 12-29 12:57 | 12-29 12:57 | the morning list for the owner |
| `nightly-coverage` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52594911773) | 12-29 19:18 | 12-29 19:18 | starts the MCP autofix again where the night missed a repository |
| `north-star-measure` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52316709912) | 12-28 14:35 | 12-28 14:35 | measures GEL's own goal |
| `open-issues` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52592166474) | 12-29 19:03 | 12-29 19:03 | lists issues an agent can take |
| `person-deletes-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52606069025) | 12-29 20:21 | 12-29 20:21 | alarm when many people's data is deleted |
| `pr-causes` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52342454726) | 12-28 16:59 | 12-28 16:59 | why pull requests got stuck, each week |
| `quota-gate` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52611882503) | 12-29 20:55 | 12-29 20:55 | bot check on a site whose traffic jumps |
| `quota-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52609082942) | 12-29 20:39 | 12-29 20:39 | alarm before the Workers request limit |
| `red-defaults` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52606084066) | 12-29 20:22 | 12-29 20:22 | lists repositories whose main is red |
| `ruleset-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52611856221) | 12-29 20:55 | 12-29 20:55 | checks that main still requires its checks |
| `schedule-watchdog` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52611906014) | 12-29 20:55 | 12-29 20:55 | starts scheduled jobs GitHub skipped, and watches the merge job |
| `site-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52606467505) | 12-29 20:24 | 12-29 20:24 | opens every live site in a browser and checks its sitemap |
| `sonar-parity` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52315039996) | 12-28 14:26 | 12-28 14:26 | SonarCloud rules GEL misses |
| `startup-failures` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52556203435) | 12-29 15:47 | 12-29 15:47 | alarm for workflows GitHub refused to start |
| `trace-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52601940101) | 12-29 19:58 | 12-29 19:58 | turns error groups from Traces into reverts and fix-list entries |
| `keep-report` | ⚪ not run yet | - | - | each month, which checks may go |

## GEL's own repository

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `meta-eval` | [🔴 failing](https://github.com/flisk-sh/gel/actions/runs/52507369579) 4 times in a row | 12-29 11:06 | 12-27 10:22 | checks each night that the guards are still right |
| `auto-release` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52586583770) | 12-29 18:32 | 12-29 18:32 | releases GEL |
| `ci` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52611895478) | 12-29 20:55 | 12-29 20:55 | tests GEL |
| `dogfood` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52612618796) | 12-29 20:59 | 12-29 20:59 | runs the guards on GEL |
| `flisk-ci` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52602012097) | 12-29 19:59 | 12-29 19:59 | dependency review and CodeQL for GEL |
| `ledger-deploy` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52601639869) | 12-29 19:57 | 12-29 19:57 | deploys the ledger, which answers that it is switched off |
| `move-v1` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52423778215) | 12-29 01:16 | 12-29 01:16 | moves the v1 tag after a release |
| `site-deploy` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52611895934) | 12-29 20:55 | 12-29 20:55 | deploys gel.flisk.si |

## The states

- **failing**: the job's last finished run failed. **late**: its schedule passed and it did not run. **never ran**: older than 8 days and no run, or the workflow is missing.
- **stuck**: a pull request is open for 24 hours or more, or has a conflict. **waits for you**: by design a person merges it.
- **delivers nothing**: the guard has findings, and the fixer opened no pull request.
- **waits for the batch**: the guard has findings, and this fixer has no pull request of its own. The next `pin` change brings the fix to each repository.
- **stopped**: the fixer merged what it could. Findings are left and nothing merged for 48 hours: the rest needs a person or a better rule.
- **works**: something merged. **started**: opened, not merged yet. **nothing to do**: no findings and no pull request.

What goes in the batch and why: [ADR 0039](https://github.com/flisk-sh/gel/blob/main/docs/adr/0039-what-goes-in-the-batch-and-one-page-that-shows-every-job.md). What each fixer found over 30 days: [fix-report.md](fix-report.md).
