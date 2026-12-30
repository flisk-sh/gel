# What GEL is doing

Written 2026-12-30 02:39 UTC from GitHub, by `scripts/status.mjs`. Pull requests are the open ones, and those opened in the last 7 days.

**34 things need a fix, 0 wait for you, 0 stopped with 0 findings left, 81 fine.** Problems are at the top of each table.

## Goes in the batch

One pull request per repository (`gel/batch`) carries all of these. 1222 opened, 907 of them with one change only.

| Change | State | Merged in a batch | Merged alone | Closed | Open | Last merge | Look at |
|---|---|---|---|---|---|---|---|
| `bench-refresh` | ✅ works | 12 | 64 | 0 | 0 | 12-28 17:17 |  |
| `ci-trim` | ✅ works | 1 | 4 | 0 | 0 | 12-27 08:33 |  |
| `codeowners` | ✅ works | 1 | 3 | 0 | 0 | 12-26 12:52 |  |
| `dependabot-alerts` | ✅ works | 3 | 4 | 0 | 0 | 12-30 01:34 |  |
| `every-site` | ✅ works | 7 | 0 | 0 | 0 | 12-29 08:00 |  |
| `icons` | ✅ works | 31 | 0 | 0 | 0 | 12-29 17:15 |  |
| `install-deps` | ✅ works | 18 | 0 | 0 | 0 | 12-26 13:58 |  |
| `menu` | ✅ works | 2 | 0 | 0 | 0 | 12-27 23:52 |  |
| `pin` | ✅ works | 1028 | 104 | 55 | 5 | 12-30 01:34 |  |
| `portal-kit` | ✅ works | 23 | 0 | 0 | 1 | 12-29 23:20 |  |
| `principles` | ✅ works | 260 | 0 | 0 | 1 | 12-30 01:32 |  |
| `safe-deploy` | ✅ works | 4 | 4 | 3 | 0 | 12-24 19:42 |  |
| `service-jwt` | ✅ works | 11 | 0 | 0 | 0 | 12-24 20:36 |  |
| `shared-pages` | ✅ works | 31 | 0 | 0 | 0 | 12-28 07:37 |  |
| `site-chrome` | ✅ works | 39 | 0 | 0 | 1 | 12-29 19:59 |  |
| `sitemap` | ✅ works | 15 | 0 | 0 | 0 | 12-29 22:06 |  |
| `sync-retry` | ✅ works | 10 | 0 | 0 | 0 | 12-26 17:26 |  |
| `template-tags` | ✅ works | 7 | 0 | 0 | 0 | 12-29 20:52 |  |
| `tool-list` | ✅ works | 2 | 0 | 0 | 0 | 12-30 00:05 |  |
| `deploy-event` | ⚪ nothing to do | 0 | 0 | 0 | 0 | - |  |
| `deploy-workflow` | ⚪ nothing to do | 0 | 0 | 0 | 0 | - |  |
| `game-list` | ⚪ nothing to do | 0 | 0 | 0 | 0 | - |  |
| `mcp-probe` | ⚪ nothing to do | 0 | 0 | 0 | 0 | - |  |
| `third-party-hosts` | ⚪ nothing to do | 0 | 0 | 0 | 0 | - |  |

## Does not go in the batch

Each has a pull request of its own, so one that fails holds back nothing else and one revert undoes it.

| Change | State | Who merges | Findings left | Merged | Closed | Open | Last merge | Look at |
|---|---|---|---|---|---|---|---|---|
| `crawl-loop` | 🔴 failing | GEL | 0 | 0 | 1 | 0 | - |  |
| `crawl-trap` | 🔴 failing | a person | 0 | 1 | 0 | 0 | 12-25 20:37 |  |
| `curl-https-only` | 🔴 failing | GEL | 40 | 4 | 0 | 0 | 12-28 15:28 |  |
| `dependabot-config` | 🔴 failing | GEL | 10 | 69 | 0 | 0 | 12-25 17:39 |  |
| `dependabot-lockfile` | 🔴 failing | GEL | 0 | 0 | 0 | 0 | - |  |
| `directory-policy` | 🔴 failing | GEL | 1146 | 0 | 0 | 0 | - |  |
| `docker-hardening` | 🔴 failing | GEL | 754 | 0 | 0 | 0 | - |  |
| `file-url-path` | 🔴 failing | GEL | 2 | 13 | 1 | 0 | 12-28 06:21 |  |
| `frozen-install` | 🔴 failing | GEL | 18 | 0 | 0 | 0 | - |  |
| `html-sanitization` | 🔴 failing | GEL | 187 | 1 | 0 | 0 | 12-30 00:20 |  |
| `install-ignore-scripts` | 🔴 failing | GEL | 1 | 0 | 0 | 0 | - |  |
| `main-input-autofocus` | 🔴 failing | GEL | 0 | 0 | 0 | 0 | - |  |
| `mcp-server` | 🔴 failing | GEL | 0 | 2 | 0 | 0 | 12-28 13:31 |  |
| `mixed-words` | 🔴 failing | GEL | 0 | 0 | 0 | 0 | - |  |
| `package-metadata` | 🔴 failing | GEL | 423 | 42 | 0 | 0 | 12-25 01:28 |  |
| `path-outside` | 🔴 failing | a person | 0 | 3 | 0 | 0 | 12-27 01:54 |  |
| `pinned-actions` | 🔴 failing | GEL | 0 | 0 | 0 | 0 | - |  |
| `privacy-page` | 🔴 failing | GEL | 2 | 36 | 6 | 2 | 12-28 14:17 | [account#58](https://redirect.github.com/flisk-sh/account/pull/58) |
| `promote-mcp-server` | 🔴 failing | GEL | - | 17 | 0 | 0 | 12-28 21:56 |  |
| `redundant-npm-install` | 🔴 failing | GEL | 0 | 2 | 0 | 0 | 12-26 00:38 |  |
| `security-txt-expiry` | 🔴 failing | a person | 0 | 2 | 0 | 0 | 12-28 13:12 |  |
| `shell-install-scripts` | 🔴 failing | GEL | 7 | 2 | 0 | 0 | 12-23 21:17 |  |
| `sonar-patterns` | 🔴 failing | GEL | 116 | 30 | 0 | 0 | 12-28 01:21 |  |
| `stale-lockfile` | 🔴 failing | GEL | 4 | 1 | 0 | 0 | 12-27 11:34 |  |
| `vite-client-types` | 🔴 failing | GEL | 0 | 1 | 0 | 0 | 12-27 23:28 |  |
| `workflow-checkout-safety` | 🔴 failing | GEL | 0 | 0 | 0 | 0 | - |  |
| `workflow-global-install` | 🔴 failing | GEL | 0 | 0 | 0 | 0 | - |  |
| `workflow-job-permissions` | 🔴 failing | GEL | 0 | 1 | 0 | 0 | 12-23 21:09 |  |
| `workflow-pipe-to-shell` | 🔴 failing | GEL | 0 | 0 | 0 | 0 | - |  |
| `workflow-timeouts` | 🔴 failing | GEL | 0 | 27 | 0 | 0 | 12-23 23:34 |  |
| `wrangler-observability` | 🔴 failing | GEL | 3 | 31 | 1 | 0 | 12-29 00:37 |  |
| `code-alerts, known kinds` | ✅ works | GEL | - | 1 | 0 | 0 | 12-24 16:01 |  |
| `flisk-files` | ✅ works | GEL | - | 5 | 0 | 0 | 12-28 06:00 |  |
| `bench-move` | ⚪ nothing to do | GEL | - | 0 | 0 | 0 | - |  |
| `code-alerts, drafts` | ⚪ nothing to do | a person | - | 0 | 3 | 0 | - |  |
| `endowment` | ⚪ nothing to do | GEL | - | 0 | 0 | 0 | - |  |
| `found` | ⚪ nothing to do | GEL | - | 0 | 0 | 0 | - |  |
| `found, drafts` | ⚪ nothing to do | a person | - | 0 | 0 | 0 | - |  |
| `open-source` | ⚪ nothing to do | GEL | - | 0 | 0 | 0 | - |  |
| `promote-guards` | ⚪ nothing to do | a person | - | 0 | 0 | 0 | - |  |
| `shared-files` | ⚪ nothing to do | GEL | 0 | 0 | 0 | 0 | - |  |

## Jobs that open pull requests

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `autofix` | [🔴 failing](https://github.com/flisk-sh/gel/actions/runs/52660200282) 3 times in a row | 12-30 02:07 | 12-29 23:53 | runs the guard fixers, one pull request per fixer and repository |
| `batch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52651589446) | 12-30 01:06 | 12-30 01:06 | puts every pending org change of a repository in one pull request |
| `bench-move` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52552628169) | 12-29 15:28 | 12-29 15:28 | moves a root bench/ folder to docs/bench/ |
| `bench-refresh` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52344203205) | 12-28 17:08 | 12-28 17:08 | fallback of the batch: fresh MCP measurements |
| `ci-trim` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52558047183) | 12-29 15:57 | 12-29 15:57 | fallback of the batch: CI cuts |
| `code-alerts` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52546984750) | 12-29 14:58 | 12-29 14:58 | CodeQL alerts no fixer covers, with GitHub's autofix |
| `codeowners` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52552219759) | 12-29 15:26 | 12-29 15:26 | fallback of the batch: code owners |
| `dependabot-alerts` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52653621052) | 12-30 01:20 | 12-30 01:20 | fallback of the batch: Dependabot alerts |
| `deploy-event` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52556625121) | 12-29 15:49 | 12-29 15:49 | fallback of the batch: deploy again after a token change |
| `deploy-workflow` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52565804414) | 12-29 16:38 | 12-29 16:38 | fallback of the batch: the shared deploy |
| `ensure-endowment` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52609731258) | 12-29 20:42 | 12-29 20:42 | turns the endowment check on in the pilot repositories |
| `flisk-files` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52316959901) | 12-28 14:37 | 12-28 14:37 | writes the example repositories' Dockerfiles again |
| `open-source` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52615358854) | 12-29 21:15 | 12-29 21:15 | adds a missing licence, and topics and a description where there are none |
| `promote` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52313958302) | 12-28 14:20 | 12-28 14:20 | proposes which guard may block |
| `safe-deploy` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52653855746) | 12-30 01:21 | 12-30 01:21 | fallback of the batch: roll back a broken deploy |
| `found` | ⚪ not run yet | - | - | adds what Ranker found to the awesome lists, after a check |

## Jobs that work on open pull requests

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `board-agent` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/46327804715) | 11-30 00:15 | 11-30 00:15 | an agent works on an issue when someone presses assign |
| `directory-sync` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52305088038) | 12-28 13:29 | 12-28 13:29 | turns the Claude directory's findings into issues and fixes |
| `merge-green` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52664416431) | 12-30 02:38 | 12-30 02:38 | merges agent, Dependabot and org pull requests that are green |
| `pr-conflicts` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52660239201) | 12-30 02:08 | 12-30 02:08 | resolves conflicts on our own branches |
| `contributor-merged` | [⚪ nothing to do](https://github.com/flisk-sh/gel/actions/runs/52646841160) | 12-30 00:33 | - | thanks a contributor after a merge |

## Jobs that watch and report

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `ledger` | [🔴 failing](https://github.com/flisk-sh/gel/actions/runs/52301968444) 4 times in a row | 12-28 13:10 | 12-28 12:56 | nothing: the ledger is switched off (ADR 0121) |
| `day-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52509122219) | 12-29 11:17 | 12-29 11:17 | runs every repository's tests as if it were a later day |
| `fix-report` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52612433080) | 12-29 20:58 | 12-29 20:58 | writes this page and the fixers' numbers |
| `heartbeat` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52662314209) | 12-30 02:22 | 12-30 02:22 | starts the merge job when GitHub's schedule is late |
| `menu-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52527151836) | 12-29 13:07 | 12-29 13:07 | opens the side menu of every site in a browser, signed in and out |
| `needs-you` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52525504253) | 12-29 12:57 | 12-29 12:57 | the morning list for the owner |
| `nightly-coverage` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52653833463) | 12-30 01:21 | 12-30 01:21 | starts the MCP autofix again where the night missed a repository |
| `north-star-measure` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52316709912) | 12-28 14:35 | 12-28 14:35 | measures GEL's own goal |
| `open-issues` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52649410748) | 12-30 00:51 | 12-30 00:51 | lists issues an agent can take |
| `person-deletes-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52658147845) | 12-30 01:52 | 12-30 01:52 | alarm when many people's data is deleted |
| `pr-causes` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52342454726) | 12-28 16:59 | 12-28 16:59 | why pull requests got stuck, each week |
| `quota-gate` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52664423200) | 12-30 02:38 | 12-30 02:38 | bot check on a site whose traffic jumps |
| `quota-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52664502517) | 12-30 02:38 | 12-30 02:38 | alarm before the Workers request limit |
| `red-defaults` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52661584011) | 12-30 02:17 | 12-30 02:17 | lists repositories whose main is red |
| `ruleset-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52658166356) | 12-30 01:52 | 12-30 01:52 | checks that main still requires its checks |
| `schedule-watchdog` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52664419919) | 12-30 02:38 | 12-30 02:38 | starts scheduled jobs GitHub skipped, and watches the merge job |
| `site-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52651631787) | 12-30 01:06 | 12-30 01:06 | opens every live site in a browser and checks its sitemap |
| `sonar-parity` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52315039996) | 12-28 14:26 | 12-28 14:26 | SonarCloud rules GEL misses |
| `startup-failures` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52556203435) | 12-29 15:47 | 12-29 15:47 | alarm for workflows GitHub refused to start |
| `trace-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52649448543) | 12-30 00:51 | 12-30 00:51 | turns error groups from Traces into reverts and fix-list entries |
| `keep-report` | ⚪ not run yet | - | - | each month, which checks may go |

## GEL's own repository

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `meta-eval` | [🔴 failing](https://github.com/flisk-sh/gel/actions/runs/52507369579) 4 times in a row | 12-29 11:06 | 12-27 10:22 | checks each night that the guards are still right |
| `auto-release` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52644845630) | 12-30 00:20 | 12-30 00:20 | releases GEL |
| `ci` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52646839844) | 12-30 00:33 | 12-30 00:33 | tests GEL |
| `dogfood` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52646840220) | 12-30 00:33 | 12-30 00:33 | runs the guards on GEL |
| `flisk-ci` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52646840187) | 12-30 00:33 | 12-30 00:33 | dependency review and CodeQL for GEL |
| `ledger-deploy` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52601639869) | 12-29 19:57 | 12-29 19:57 | deploys the ledger, which answers that it is switched off |
| `move-v1` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52645144748) | 12-30 00:22 | 12-30 00:22 | moves the v1 tag after a release |
| `site-deploy` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52641546909) | 12-29 23:59 | 12-29 23:59 | deploys gel.flisk.si |

## The states

- **failing**: the job's last finished run failed. **late**: its schedule passed and it did not run. **never ran**: older than 8 days and no run, or the workflow is missing.
- **stuck**: a pull request is open for 24 hours or more, or has a conflict. **waits for you**: by design a person merges it.
- **delivers nothing**: the guard has findings, and the fixer opened no pull request.
- **waits for the batch**: the guard has findings, and this fixer has no pull request of its own. The next `pin` change brings the fix to each repository.
- **stopped**: the fixer merged what it could. Findings are left and nothing merged for 48 hours: the rest needs a person or a better rule.
- **works**: something merged. **started**: opened, not merged yet. **nothing to do**: no findings and no pull request.

What goes in the batch and why: [ADR 0039](https://github.com/flisk-sh/gel/blob/main/docs/adr/0039-what-goes-in-the-batch-and-one-page-that-shows-every-job.md). What each fixer found over 30 days: [fix-report.md](fix-report.md).
