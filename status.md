# What GEL is doing

Written 2026-12-30 14:29 UTC from GitHub, by `scripts/status.mjs`. Pull requests are the open ones, and those opened in the last 7 days.

**33 things need a fix, 0 wait for you, 6 stopped with 563 findings left, 76 fine.** Problems are at the top of each table.

## Goes in the batch

One pull request per repository (`gel/batch`) carries all of these. 1271 opened, 931 of them with one change only.

| Change | State | Merged in a batch | Merged alone | Closed | Open | Last merge | Look at |
|---|---|---|---|---|---|---|---|
| `bench-refresh` | 🔴 failing | 12 | 64 | 0 | 0 | 12-28 17:17 |  |
| `ci-trim` | 🔴 failing | 1 | 5 | 0 | 0 | 12-30 12:00 |  |
| `codeowners` | 🔴 failing | 1 | 3 | 0 | 0 | 12-26 12:52 |  |
| `dependabot-alerts` | 🔴 failing | 4 | 6 | 0 | 0 | 12-30 07:14 |  |
| `deploy-event` | 🔴 failing | 0 | 0 | 0 | 0 | - |  |
| `deploy-workflow` | 🔴 failing | 0 | 0 | 0 | 0 | - |  |
| `every-site` | 🔴 failing | 8 | 0 | 0 | 0 | 12-30 07:31 |  |
| `game-list` | 🔴 failing | 0 | 0 | 0 | 0 | - |  |
| `icons` | 🔴 failing | 31 | 0 | 0 | 0 | 12-29 17:15 |  |
| `install-deps` | 🔴 failing | 18 | 0 | 0 | 0 | 12-26 13:58 |  |
| `mcp-probe` | 🔴 failing | 0 | 0 | 0 | 0 | - |  |
| `menu` | 🔴 failing | 2 | 0 | 0 | 0 | 12-27 23:52 |  |
| `pin` | 🔴 failing | 1074 | 104 | 56 | 6 | 12-30 13:57 |  |
| `portal-kit` | 🔴 failing | 24 | 0 | 0 | 0 | 12-30 07:47 |  |
| `principles` | 🔴 failing | 285 | 0 | 1 | 1 | 12-30 13:45 |  |
| `safe-deploy` | 🔴 failing | 4 | 4 | 3 | 0 | 12-24 19:42 |  |
| `service-jwt` | 🔴 failing | 11 | 0 | 0 | 0 | 12-24 20:36 |  |
| `shared-pages` | 🔴 failing | 31 | 0 | 0 | 0 | 12-28 07:37 |  |
| `site-chrome` | 🔴 failing | 39 | 0 | 1 | 0 | 12-29 19:59 |  |
| `sitemap` | 🔴 failing | 15 | 0 | 0 | 0 | 12-29 22:06 |  |
| `sync-retry` | 🔴 failing | 10 | 0 | 0 | 0 | 12-26 17:26 |  |
| `template-tags` | 🔴 failing | 8 | 0 | 0 | 0 | 12-30 07:32 |  |
| `third-party-hosts` | 🔴 failing | 0 | 0 | 0 | 0 | - |  |
| `tool-list` | 🔴 failing | 2 | 0 | 0 | 0 | 12-30 00:05 |  |

## Does not go in the batch

Each has a pull request of its own, so one that fails holds back nothing else and one revert undoes it.

| Change | State | Who merges | Findings left | Merged | Closed | Open | Last merge | Look at |
|---|---|---|---|---|---|---|---|---|
| `directory-policy` | 🔴 delivers nothing | GEL | 1146 | 0 | 0 | 0 | - |  |
| `docker-hardening` | 🔴 delivers nothing | GEL | 754 | 0 | 0 | 0 | - |  |
| `frozen-install` | 🔴 delivers nothing | GEL | 18 | 0 | 0 | 0 | - |  |
| `install-ignore-scripts` | 🔴 delivers nothing | GEL | 1 | 0 | 0 | 0 | - |  |
| `privacy-page` | 🔴 stuck | GEL | 2 | 36 | 6 | 2 | 12-28 14:17 | [account#58](https://redirect.github.com/flisk-sh/account/pull/58) |
| `shared-files` | 🔴 failing | GEL | 2 | 0 | 0 | 0 | - |  |
| `dependabot-config` | 🟠 stopped | GEL | 10 | 69 | 0 | 0 | 12-25 17:39 |  |
| `file-url-path` | 🟠 stopped | GEL | 2 | 13 | 1 | 0 | 12-28 06:21 |  |
| `package-metadata` | 🟠 stopped | GEL | 423 | 42 | 0 | 0 | 12-25 01:28 |  |
| `shell-install-scripts` | 🟠 stopped | GEL | 7 | 2 | 0 | 0 | 12-23 21:17 |  |
| `sonar-patterns` | 🟠 stopped | GEL | 117 | 30 | 0 | 0 | 12-28 01:21 |  |
| `stale-lockfile` | 🟠 stopped | GEL | 4 | 1 | 0 | 0 | 12-27 11:34 |  |
| `code-alerts, known kinds` | ✅ works | GEL | - | 1 | 0 | 0 | 12-24 16:01 |  |
| `crawl-trap` | ✅ works | a person | 0 | 1 | 0 | 0 | 12-25 20:37 |  |
| `curl-https-only` | ✅ works | GEL | 40 | 4 | 0 | 0 | 12-28 15:28 |  |
| `dependabot-lockfile` | ✅ works | GEL | 2 | 2 | 0 | 0 | 12-30 12:45 |  |
| `flisk-files` | ✅ works | GEL | - | 5 | 0 | 0 | 12-28 06:00 |  |
| `html-sanitization` | ✅ works | GEL | 188 | 1 | 0 | 0 | 12-30 00:20 |  |
| `main-input-autofocus` | ✅ works | GEL | 1 | 3 | 0 | 0 | 12-30 12:46 |  |
| `mcp-server` | ✅ works | GEL | 0 | 2 | 0 | 0 | 12-28 13:31 |  |
| `mixed-words` | ✅ works | GEL | 5 | 5 | 0 | 0 | 12-30 12:10 |  |
| `path-outside` | ✅ works | a person | 0 | 3 | 0 | 0 | 12-27 01:54 |  |
| `promote-mcp-server` | ✅ works | GEL | - | 17 | 0 | 0 | 12-28 21:56 |  |
| `redundant-npm-install` | ✅ works | GEL | 0 | 2 | 0 | 0 | 12-26 00:38 |  |
| `security-txt-expiry` | ✅ works | a person | 0 | 2 | 0 | 0 | 12-28 13:12 |  |
| `vite-client-types` | ✅ works | GEL | 0 | 1 | 0 | 0 | 12-27 23:28 |  |
| `workflow-job-permissions` | ✅ works | GEL | 0 | 1 | 0 | 0 | 12-23 21:09 |  |
| `workflow-timeouts` | ✅ works | GEL | 0 | 27 | 0 | 0 | 12-23 23:34 |  |
| `wrangler-observability` | ✅ works | GEL | 3 | 31 | 1 | 0 | 12-29 00:37 |  |
| `bench-move` | ⚪ nothing to do | GEL | - | 0 | 0 | 0 | - |  |
| `code-alerts, drafts` | ⚪ nothing to do | a person | - | 0 | 3 | 0 | - |  |
| `crawl-loop` | ⚪ nothing to do | GEL | 0 | 0 | 1 | 0 | - |  |
| `endowment` | ⚪ nothing to do | GEL | - | 0 | 0 | 0 | - |  |
| `found` | ⚪ nothing to do | GEL | - | 0 | 0 | 0 | - |  |
| `found, drafts` | ⚪ nothing to do | a person | - | 0 | 0 | 0 | - |  |
| `open-source` | ⚪ nothing to do | GEL | - | 0 | 0 | 0 | - |  |
| `pinned-actions` | ⚪ nothing to do | GEL | 0 | 0 | 0 | 0 | - |  |
| `promote-guards` | ⚪ nothing to do | a person | - | 0 | 0 | 0 | - |  |
| `workflow-checkout-safety` | ⚪ nothing to do | GEL | 0 | 0 | 0 | 0 | - |  |
| `workflow-global-install` | ⚪ nothing to do | GEL | 0 | 0 | 0 | 0 | - |  |
| `workflow-pipe-to-shell` | ⚪ nothing to do | GEL | 0 | 0 | 0 | 0 | - |  |

## Jobs that open pull requests

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `batch` | [🔴 failing](https://github.com/flisk-sh/gel/actions/runs/52756762980) | 12-30 13:10 | 12-30 12:00 | puts every pending org change of a repository in one pull request |
| `dependabot-alerts` | [🔴 failing](https://github.com/flisk-sh/gel/actions/runs/52754306423) 3 times in a row | 12-30 12:55 | 12-30 01:20 | fallback of the batch: Dependabot alerts |
| `autofix` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52764547479) | 12-30 13:56 | 12-30 13:56 | runs the guard fixers, one pull request per fixer and repository |
| `bench-move` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52702216614) | 12-30 07:21 | 12-30 07:21 | moves a root bench/ folder to docs/bench/ |
| `bench-refresh` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52344203205) | 12-28 17:08 | 12-28 17:08 | fallback of the batch: fresh MCP measurements |
| `ci-trim` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52710367083) | 12-30 08:17 | 12-30 08:17 | fallback of the batch: CI cuts |
| `code-alerts` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52768095358) | 12-30 14:16 | 12-30 14:16 | CodeQL alerts no fixer covers, with GitHub's autofix |
| `codeowners` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52700901894) | 12-30 07:12 | 12-30 07:12 | fallback of the batch: code owners |
| `deploy-event` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52708013907) | 12-30 08:02 | 12-30 08:02 | fallback of the batch: deploy again after a token change |
| `deploy-workflow` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52717339133) | 12-30 09:03 | 12-30 09:03 | fallback of the batch: the shared deploy |
| `ensure-endowment` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52710381835) | 12-30 08:18 | 12-30 08:18 | turns the endowment check on in the pilot repositories |
| `flisk-files` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52316959901) | 12-28 14:37 | 12-28 14:37 | writes the example repositories' Dockerfiles again |
| `found` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52749331408) | 12-30 12:24 | 12-30 12:24 | adds what Ranker found to the awesome lists, after a check |
| `open-source` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52702581812) | 12-30 07:23 | 12-30 07:23 | adds a missing licence, and topics and a description where there are none |
| `promote` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52313958302) | 12-28 14:20 | 12-28 14:20 | proposes which guard may block |
| `safe-deploy` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52759480223) | 12-30 13:26 | 12-30 13:26 | fallback of the batch: roll back a broken deploy |

## Jobs that work on open pull requests

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `board-agent` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/46327804715) | 11-30 00:15 | 11-30 00:15 | an agent works on an issue when someone presses assign |
| `directory-sync` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52305088038) | 12-28 13:29 | 12-28 13:29 | turns the Claude directory's findings into issues and fixes |
| `merge-green` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52769845450) | 12-30 14:26 | 12-30 14:26 | merges agent, Dependabot and org pull requests that are green |
| `pr-conflicts` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52767239073) | 12-30 14:12 | 12-30 14:12 | resolves conflicts on our own branches |
| `contributor-merged` | [⚪ nothing to do](https://github.com/flisk-sh/gel/actions/runs/52751193423) | 12-30 12:35 | - | thanks a contributor after a merge |

## Jobs that watch and report

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `ledger` | [🔴 failing](https://github.com/flisk-sh/gel/actions/runs/52301968444) 4 times in a row | 12-28 13:10 | 12-28 12:56 | nothing: the ledger is switched off (ADR 0121) |
| `day-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52735237556) | 12-30 10:55 | 12-30 10:55 | runs every repository's tests as if it were a later day |
| `fix-report` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52714295700) | 12-30 08:43 | 12-30 08:43 | writes this page and the fixers' numbers |
| `heartbeat` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52767150432) | 12-30 14:11 | 12-30 14:11 | starts the merge job when GitHub's schedule is late |
| `menu-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52748567006) | 12-30 12:19 | 12-30 12:19 | opens the side menu of every site in a browser, signed in and out |
| `needs-you` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52747039105) | 12-30 12:09 | 12-30 12:09 | the morning list for the owner |
| `nightly-coverage` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52756797188) | 12-30 13:10 | 12-30 13:10 | starts the MCP autofix again where the night missed a repository |
| `north-star-measure` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52316709912) | 12-28 14:35 | 12-28 14:35 | measures GEL's own goal |
| `open-issues` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52754338737) | 12-30 12:55 | 12-30 12:55 | lists issues an agent can take |
| `person-deletes-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52769992714) | 12-30 14:27 | 12-30 14:27 | alarm when many people's data is deleted |
| `pr-causes` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52342454726) | 12-28 16:59 | 12-28 16:59 | why pull requests got stuck, each week |
| `quota-gate` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52769854521) | 12-30 14:26 | 12-30 14:26 | bot check on a site whose traffic jumps |
| `quota-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52762024535) | 12-30 13:41 | 12-30 13:41 | alarm before the Workers request limit |
| `red-defaults` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52759471580) | 12-30 13:26 | 12-30 13:26 | lists repositories whose main is red |
| `ruleset-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52764596980) | 12-30 13:56 | 12-30 13:56 | checks that main still requires its checks |
| `schedule-watchdog` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52769850046) | 12-30 14:26 | 12-30 14:26 | starts scheduled jobs GitHub skipped, and watches the merge job |
| `site-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52756827319) | 12-30 13:10 | 12-30 13:10 | opens every live site in a browser and checks its sitemap |
| `sonar-parity` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52315039996) | 12-28 14:26 | 12-28 14:26 | SonarCloud rules GEL misses |
| `startup-failures` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52708059903) | 12-30 08:02 | 12-30 08:02 | alarm for workflows GitHub refused to start |
| `trace-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52748734486) | 12-30 12:20 | 12-30 12:20 | turns error groups from Traces into reverts and fix-list entries |
| `keep-report` | ⚪ not run yet | - | - | each month, which checks may go |

## GEL's own repository

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `auto-release` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52757117239) | 12-30 13:12 | 12-30 13:12 | releases GEL |
| `ci` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52751192461) | 12-30 12:35 | 12-30 12:35 | tests GEL |
| `dogfood` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52751192851) | 12-30 12:35 | 12-30 12:35 | runs the guards on GEL |
| `flisk-ci` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52751192876) | 12-30 12:35 | 12-30 12:35 | dependency review and CodeQL for GEL |
| `ledger-deploy` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52601639869) | 12-29 19:57 | 12-29 19:57 | deploys the ledger, which answers that it is switched off |
| `meta-eval` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52734365609) | 12-30 10:49 | 12-30 10:49 | checks each night that the guards are still right |
| `move-v1` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52757168040) | 12-30 13:12 | 12-30 13:12 | moves the v1 tag after a release |
| `site-deploy` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52689568373) | 12-30 05:48 | 12-30 05:48 | deploys gel.flisk.si |

## The states

- **failing**: the job's last finished run failed. **late**: its schedule passed and it did not run. **never ran**: older than 8 days and no run, or the workflow is missing.
- **stuck**: a pull request is open for 24 hours or more, or has a conflict. **waits for you**: by design a person merges it.
- **delivers nothing**: the guard has findings, and the fixer opened no pull request.
- **waits for the batch**: the guard has findings, and this fixer has no pull request of its own. The next `pin` change brings the fix to each repository.
- **stopped**: the fixer merged what it could. Findings are left and nothing merged for 48 hours: the rest needs a person or a better rule.
- **works**: something merged. **started**: opened, not merged yet. **nothing to do**: no findings and no pull request.

What goes in the batch and why: [ADR 0039](https://github.com/flisk-sh/gel/blob/main/docs/adr/0039-what-goes-in-the-batch-and-one-page-that-shows-every-job.md). What each fixer found over 30 days: [fix-report.md](fix-report.md).
