# What GEL is doing

Written 2026-12-28 14:38 UTC from GitHub, by `scripts/status.mjs`. Pull requests are the open ones, and those opened in the last 7 days.

**29 things need a fix, 0 wait for you, 8 stopped with 2529 findings left, 69 fine.** Problems are at the top of each table.

## Goes in the batch

One pull request per repository (`gel/batch`) carries all of these. 1154 opened, 942 of them with one change only.

| Change | State | Merged in a batch | Merged alone | Closed | Open | Last merge | Look at |
|---|---|---|---|---|---|---|---|
| `bench-refresh` | 🔴 failing | 12 | 74 | 0 | 0 | 12-28 13:03 |  |
| `ci-trim` | 🔴 failing | 6 | 95 | 2 | 0 | 12-27 08:33 |  |
| `codeowners` | 🔴 failing | 1 | 3 | 0 | 0 | 12-26 12:52 |  |
| `dependabot-alerts` | 🔴 failing | 1 | 16 | 1 | 0 | 12-27 02:43 |  |
| `deploy-event` | 🔴 failing | 0 | 0 | 0 | 0 | - |  |
| `deploy-workflow` | 🔴 failing | 0 | 7 | 0 | 0 | 12-21 17:13 |  |
| `every-site` | 🔴 failing | 4 | 0 | 0 | 0 | 12-28 07:32 |  |
| `game-list` | 🔴 failing | 0 | 0 | 0 | 0 | - |  |
| `icons` | 🔴 failing | 38 | 0 | 0 | 0 | 12-27 01:36 |  |
| `install-deps` | 🔴 failing | 18 | 0 | 0 | 0 | 12-26 13:58 |  |
| `mcp-probe` | 🔴 failing | 0 | 0 | 0 | 0 | - |  |
| `menu` | 🔴 failing | 2 | 0 | 0 | 0 | 12-27 23:52 |  |
| `pin` | 🔴 failing | 931 | 464 | 58 | 0 | 12-28 13:03 |  |
| `portal-kit` | 🔴 failing | 14 | 0 | 0 | 0 | 12-28 07:38 |  |
| `principles` | 🔴 failing | 160 | 0 | 0 | 0 | 12-28 13:03 |  |
| `safe-deploy` | 🔴 failing | 5 | 6 | 3 | 0 | 12-24 19:42 |  |
| `service-jwt` | 🔴 failing | 11 | 0 | 0 | 0 | 12-24 20:36 |  |
| `shared-pages` | 🔴 failing | 31 | 0 | 0 | 0 | 12-28 07:37 |  |
| `site-chrome` | 🔴 failing | 37 | 0 | 0 | 0 | 12-24 00:23 |  |
| `sitemap` | 🔴 failing | 13 | 0 | 0 | 0 | 12-26 12:36 |  |
| `sync-retry` | 🔴 failing | 10 | 0 | 0 | 0 | 12-26 17:26 |  |
| `template-tags` | 🔴 failing | 3 | 0 | 0 | 0 | 12-27 19:19 |  |
| `third-party-hosts` | 🔴 failing | 9 | 0 | 6 | 0 | 12-22 22:38 |  |

## Does not go in the batch

Each has a pull request of its own, so one that fails holds back nothing else and one revert undoes it.

| Change | State | Who merges | Findings left | Merged | Closed | Open | Last merge | Look at |
|---|---|---|---|---|---|---|---|---|
| `frozen-install` | 🔴 delivers nothing | GEL | 18 | 0 | 1 | 0 | - |  |
| `shared-files` | 🔴 failing | GEL | 13 | 0 | 0 | 0 | - |  |
| `dependabot-config` | 🟠 stopped | GEL | 10 | 69 | 0 | 0 | 12-25 17:39 |  |
| `directory-policy` | 🟠 stopped | GEL | 1146 | 1 | 0 | 0 | 12-24 01:11 |  |
| `docker-hardening` | 🟠 stopped | GEL | 754 | 18 | 0 | 0 | 12-22 21:04 |  |
| `html-sanitization` | 🟠 stopped | GEL | 185 | 10 | 0 | 0 | 12-22 00:00 |  |
| `install-ignore-scripts` | 🟠 stopped | GEL | 1 | 7 | 0 | 0 | 12-22 00:05 |  |
| `package-metadata` | 🟠 stopped | GEL | 424 | 42 | 0 | 0 | 12-25 01:28 |  |
| `shell-install-scripts` | 🟠 stopped | GEL | 7 | 20 | 0 | 0 | 12-23 21:17 |  |
| `wrangler-observability` | 🟠 stopped | GEL | 2 | 30 | 1 | 0 | 12-24 22:38 |  |
| `bench-move` | ✅ works | GEL | - | 29 | 0 | 0 | 12-21 10:26 |  |
| `code-alerts, drafts` | ✅ works | a person | - | 2 | 23 | 0 | 12-22 16:28 |  |
| `code-alerts, known kinds` | ✅ works | GEL | - | 13 | 2 | 0 | 12-24 16:01 |  |
| `crawl-trap` | ✅ works | a person | 0 | 1 | 0 | 0 | 12-25 20:37 |  |
| `curl-https-only` | ✅ works | GEL | 41 | 10 | 0 | 0 | 12-27 19:13 |  |
| `endowment` | ✅ works | GEL | - | 14 | 0 | 0 | 12-21 18:00 |  |
| `file-url-path` | ✅ works | GEL | 2 | 13 | 1 | 0 | 12-28 06:21 |  |
| `flisk-files` | ✅ works | GEL | - | 9 | 0 | 0 | 12-28 06:00 |  |
| `mcp-server` | ✅ works | GEL | 0 | 11 | 0 | 0 | 12-28 13:31 |  |
| `path-outside` | ✅ works | a person | 0 | 3 | 0 | 0 | 12-27 01:54 |  |
| `privacy-page` | ✅ works | GEL | 1 | 68 | 7 | 0 | 12-28 14:17 |  |
| `promote-mcp-server` | ✅ works | GEL | - | 15 | 0 | 0 | 12-28 13:17 |  |
| `redundant-npm-install` | ✅ works | GEL | 0 | 2 | 0 | 0 | 12-26 00:38 |  |
| `security-txt-expiry` | ✅ works | a person | 0 | 2 | 0 | 0 | 12-28 13:12 |  |
| `sonar-patterns` | ✅ works | GEL | 116 | 30 | 0 | 0 | 12-28 01:21 |  |
| `stale-lockfile` | ✅ works | GEL | 0 | 1 | 0 | 0 | 12-27 11:34 |  |
| `vite-client-types` | ✅ works | GEL | 0 | 3 | 0 | 0 | 12-27 23:28 |  |
| `workflow-global-install` | ✅ works | GEL | 0 | 16 | 0 | 0 | 12-22 11:57 |  |
| `workflow-job-permissions` | ✅ works | GEL | 0 | 2 | 0 | 0 | 12-23 21:09 |  |
| `workflow-pipe-to-shell` | ✅ works | GEL | 0 | 7 | 0 | 0 | 12-22 01:50 |  |
| `workflow-timeouts` | ✅ works | GEL | 0 | 27 | 0 | 0 | 12-23 23:34 |  |
| `crawl-loop` | ⚪ nothing to do | GEL | 0 | 0 | 1 | 0 | - |  |
| `pinned-actions` | ⚪ nothing to do | GEL | 0 | 0 | 0 | 0 | - |  |
| `promote-guards` | ⚪ nothing to do | a person | - | 0 | 0 | 0 | - |  |
| `workflow-checkout-safety` | ⚪ nothing to do | GEL | 0 | 0 | 0 | 0 | - |  |

## Jobs that open pull requests

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `batch` | [🔴 failing](https://github.com/flisk-sh/gel/actions/runs/52300827839) | 12-28 13:04 | 12-28 07:11 | puts every pending org change of a repository in one pull request |
| `autofix` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52306847591) | 12-28 13:39 | 12-28 13:39 | runs the guard fixers, one pull request per fixer and repository |
| `bench-move` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52248360302) | 12-28 07:30 | 12-28 07:30 | moves a root bench/ folder to docs/bench/ |
| `bench-refresh` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52246105210) | 12-28 07:14 | 12-28 07:14 | fallback of the batch: fresh MCP measurements |
| `ci-trim` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52257496523) | 12-28 08:32 | 12-28 08:32 | fallback of the batch: CI cuts |
| `code-alerts` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52241769971) | 12-28 06:43 | 12-28 06:43 | CodeQL alerts no fixer covers, with GitHub's autofix |
| `codeowners` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52246112617) | 12-28 07:14 | 12-28 07:14 | fallback of the batch: code owners |
| `dependabot-alerts` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52300691945) | 12-28 13:03 | 12-28 13:03 | fallback of the batch: Dependabot alerts |
| `deploy-event` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52252745127) | 12-28 08:01 | 12-28 08:01 | fallback of the batch: deploy again after a token change |
| `deploy-workflow` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52262159758) | 12-28 09:03 | 12-28 09:03 | fallback of the batch: the shared deploy |
| `ensure-endowment` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52255068977) | 12-28 08:16 | 12-28 08:16 | turns the endowment check on in the pilot repositories |
| `flisk-files` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52316959901) | 12-28 14:37 | 12-28 14:37 | writes the example repositories' Dockerfiles again |
| `promote` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52313958302) | 12-28 14:20 | 12-28 14:20 | proposes which guard may block |
| `safe-deploy` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52304238047) | 12-28 13:24 | 12-28 13:24 | fallback of the batch: roll back a broken deploy |

## Jobs that work on open pull requests

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `board-agent` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/46327804715) | 11-30 00:15 | 11-30 00:15 | an agent works on an issue when someone presses assign |
| `directory-sync` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52305088038) | 12-28 13:29 | 12-28 13:29 | turns the Claude directory's findings into issues and fixes |
| `merge-green` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52316959623) | 12-28 14:37 | 12-28 14:37 | merges agent, Dependabot and org pull requests that are green |
| `pr-conflicts` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52317039234) | 12-28 14:37 | 12-28 14:37 | resolves conflicts on our own branches |
| `contributor-merged` | [⚪ nothing to do](https://github.com/flisk-sh/gel/actions/runs/52309115966) | 12-28 13:53 | - | thanks a contributor after a merge |

## Jobs that watch and report

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `ledger` | [🔴 failing](https://github.com/flisk-sh/gel/actions/runs/52301968444) 4 times in a row | 12-28 13:10 | 12-28 12:56 | nothing: the ledger is switched off (ADR 0121) |
| `site-watch` | [🔴 failing](https://github.com/flisk-sh/gel/actions/runs/52297967346) 3 times in a row | 12-28 12:46 | 12-28 11:51 | opens every live site in a browser and checks its sitemap |
| `day-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52284390790) | 12-28 11:21 | 12-28 11:21 | runs every repository's tests as if it were a later day |
| `fix-report` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52260731839) | 12-28 08:53 | 12-28 08:53 | writes this page and the fixers' numbers |
| `heartbeat` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52314161438) | 12-28 14:21 | 12-28 14:21 | starts the merge job when GitHub's schedule is late |
| `menu-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52307397366) | 12-28 13:43 | 12-28 13:43 | opens the side menu of every site in a browser, signed in and out |
| `needs-you` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52306322340) | 12-28 13:36 | 12-28 13:36 | the morning list for the owner |
| `nightly-coverage` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52304210258) | 12-28 13:24 | 12-28 13:24 | starts the MCP autofix again where the night missed a repository |
| `north-star-measure` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52316709912) | 12-28 14:35 | 12-28 14:35 | measures GEL's own goal |
| `open-issues` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52298665220) | 12-28 12:50 | 12-28 12:50 | lists issues an agent can take |
| `person-deletes-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52314292450) | 12-28 14:22 | 12-28 14:22 | alarm when many people's data is deleted |
| `quota-gate` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52316972711) | 12-28 14:37 | 12-28 14:37 | bot check on a site whose traffic jumps |
| `quota-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52306468438) | 12-28 13:37 | 12-28 13:37 | alarm before the Workers request limit |
| `red-defaults` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52314308329) | 12-28 14:22 | 12-28 14:22 | lists repositories whose main is red |
| `ruleset-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52309329923) | 12-28 13:54 | 12-28 13:54 | checks that main still requires its checks |
| `schedule-watchdog` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52316964067) | 12-28 14:37 | 12-28 14:37 | starts scheduled jobs GitHub skipped, and watches the merge job |
| `sonar-parity` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52315039996) | 12-28 14:26 | 12-28 14:26 | SonarCloud rules GEL misses |
| `startup-failures` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52252791052) | 12-28 08:01 | 12-28 08:01 | alarm for workflows GitHub refused to start |
| `trace-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52298689578) | 12-28 12:51 | 12-28 12:51 | turns error groups from Traces into reverts and fix-list entries |
| `keep-report` | ⚪ not run yet | - | - | each month, which checks may go |
| `pr-causes` | ⚪ not run yet | - | - | why pull requests got stuck, each week |

## GEL's own repository

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `meta-eval` | [🔴 failing](https://github.com/flisk-sh/gel/actions/runs/52287093192) 2 times in a row | 12-28 11:38 | 12-27 10:22 | checks each night that the guards are still right |
| `auto-release` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52293722253) | 12-28 12:20 | 12-28 12:20 | releases GEL |
| `ci` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52309114214) | 12-28 13:53 | 12-28 13:53 | tests GEL |
| `dogfood` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52309114261) | 12-28 13:53 | 12-28 13:53 | runs the guards on GEL |
| `flisk-ci` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52309114539) | 12-28 13:53 | 12-28 13:53 | dependency review and CodeQL for GEL |
| `ledger-deploy` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52302450238) | 12-28 13:13 | 12-28 13:13 | deploys the ledger, which answers that it is switched off |
| `move-v1` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52294063282) | 12-28 12:22 | 12-28 12:22 | moves the v1 tag after a release |
| `site-deploy` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52295799376) | 12-28 12:33 | 12-28 12:33 | deploys gel.flisk.si |

## The states

- **failing**: the job's last finished run failed. **late**: its schedule passed and it did not run. **never ran**: older than 8 days and no run, or the workflow is missing.
- **stuck**: a pull request is open for 24 hours or more, or has a conflict. **waits for you**: by design a person merges it.
- **delivers nothing**: the guard has findings, and the fixer opened no pull request.
- **waits for the batch**: the guard has findings, and this fixer has no pull request of its own. The next `pin` change brings the fix to each repository.
- **stopped**: the fixer merged what it could. Findings are left and nothing merged for 48 hours: the rest needs a person or a better rule.
- **works**: something merged. **started**: opened, not merged yet. **nothing to do**: no findings and no pull request.

What goes in the batch and why: [ADR 0039](https://github.com/flisk-sh/gel/blob/main/docs/adr/0039-what-goes-in-the-batch-and-one-page-that-shows-every-job.md). What each fixer found over 30 days: [fix-report.md](fix-report.md).
