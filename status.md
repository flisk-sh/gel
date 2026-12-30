# What GEL is doing

Written 2026-12-30 08:34 UTC from GitHub, by `scripts/status.mjs`. Pull requests are the open ones, and those opened in the last 7 days.

**36 things need a fix, 0 wait for you, 6 stopped with 562 findings left, 73 fine.** Problems are at the top of each table.

## Goes in the batch

One pull request per repository (`gel/batch`) carries all of these. 1246 opened, 914 of them with one change only.

| Change | State | Merged in a batch | Merged alone | Closed | Open | Last merge | Look at |
|---|---|---|---|---|---|---|---|
| `bench-refresh` | 🔴 failing | 12 | 64 | 0 | 0 | 12-28 17:17 |  |
| `ci-trim` | 🔴 failing | 1 | 4 | 0 | 1 | 12-27 08:33 |  |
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
| `pin` | 🔴 failing | 1048 | 104 | 55 | 8 | 12-30 07:47 |  |
| `portal-kit` | 🔴 failing | 24 | 0 | 0 | 1 | 12-30 07:47 |  |
| `principles` | 🔴 failing | 274 | 0 | 0 | 4 | 12-30 07:47 |  |
| `safe-deploy` | 🔴 failing | 4 | 4 | 3 | 0 | 12-24 19:42 |  |
| `service-jwt` | 🔴 failing | 11 | 0 | 0 | 0 | 12-24 20:36 |  |
| `shared-pages` | 🔴 failing | 31 | 0 | 0 | 0 | 12-28 07:37 |  |
| `site-chrome` | 🔴 failing | 39 | 0 | 0 | 1 | 12-29 19:59 |  |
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
| `found` | 🔴 failing | GEL | - | 0 | 0 | 0 | - |  |
| `found, drafts` | 🔴 failing | a person | - | 0 | 0 | 0 | - |  |
| `frozen-install` | 🔴 delivers nothing | GEL | 18 | 0 | 0 | 0 | - |  |
| `install-ignore-scripts` | 🔴 delivers nothing | GEL | 1 | 0 | 0 | 0 | - |  |
| `privacy-page` | 🔴 stuck | GEL | 2 | 36 | 6 | 2 | 12-28 14:17 | [account#58](https://redirect.github.com/flisk-sh/account/pull/58) |
| `shared-files` | 🔴 failing | GEL | 1 | 0 | 0 | 0 | - |  |
| `dependabot-config` | 🟠 stopped | GEL | 10 | 69 | 0 | 0 | 12-25 17:39 |  |
| `file-url-path` | 🟠 stopped | GEL | 2 | 13 | 1 | 0 | 12-28 06:21 |  |
| `package-metadata` | 🟠 stopped | GEL | 423 | 42 | 0 | 0 | 12-25 01:28 |  |
| `shell-install-scripts` | 🟠 stopped | GEL | 7 | 2 | 0 | 0 | 12-23 21:17 |  |
| `sonar-patterns` | 🟠 stopped | GEL | 116 | 30 | 0 | 0 | 12-28 01:21 |  |
| `stale-lockfile` | 🟠 stopped | GEL | 4 | 1 | 0 | 0 | 12-27 11:34 |  |
| `code-alerts, known kinds` | ✅ works | GEL | - | 1 | 0 | 0 | 12-24 16:01 |  |
| `crawl-trap` | ✅ works | a person | 0 | 1 | 0 | 0 | 12-25 20:37 |  |
| `curl-https-only` | ✅ works | GEL | 40 | 4 | 0 | 0 | 12-28 15:28 |  |
| `flisk-files` | ✅ works | GEL | - | 5 | 0 | 0 | 12-28 06:00 |  |
| `html-sanitization` | ✅ works | GEL | 188 | 1 | 0 | 0 | 12-30 00:20 |  |
| `main-input-autofocus` | ✅ works | GEL | 2 | 2 | 0 | 0 | 12-30 07:00 |  |
| `mcp-server` | ✅ works | GEL | 0 | 2 | 0 | 0 | 12-28 13:31 |  |
| `mixed-words` | ✅ works | GEL | 0 | 2 | 0 | 3 | 12-30 06:45 |  |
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
| `dependabot-lockfile` | ⚪ nothing to do | GEL | 0 | 0 | 0 | 0 | - |  |
| `endowment` | ⚪ nothing to do | GEL | - | 0 | 0 | 0 | - |  |
| `open-source` | ⚪ nothing to do | GEL | - | 0 | 0 | 0 | - |  |
| `pinned-actions` | ⚪ nothing to do | GEL | 0 | 0 | 0 | 0 | - |  |
| `promote-guards` | ⚪ nothing to do | a person | - | 0 | 0 | 0 | - |  |
| `workflow-checkout-safety` | ⚪ nothing to do | GEL | 0 | 0 | 0 | 0 | - |  |
| `workflow-global-install` | ⚪ nothing to do | GEL | 0 | 0 | 0 | 0 | - |  |
| `workflow-pipe-to-shell` | ⚪ nothing to do | GEL | 0 | 0 | 0 | 0 | - |  |

## Jobs that open pull requests

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `batch` | [🔴 failing](https://github.com/flisk-sh/gel/actions/runs/52698951422) | 12-30 06:58 | 12-30 01:06 | puts every pending org change of a repository in one pull request |
| `dependabot-alerts` | [🔴 failing](https://github.com/flisk-sh/gel/actions/runs/52682816789) | 12-30 04:56 | 12-30 01:20 | fallback of the batch: Dependabot alerts |
| `found` | [🔴 failing](https://github.com/flisk-sh/gel/actions/runs/52700915108) 3 times in a row | 12-30 07:12 | - | adds what Ranker found to the awesome lists, after a check |
| `autofix` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52707996000) | 12-30 08:02 | 12-30 08:02 | runs the guard fixers, one pull request per fixer and repository |
| `bench-move` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52702216614) | 12-30 07:21 | 12-30 07:21 | moves a root bench/ folder to docs/bench/ |
| `bench-refresh` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52344203205) | 12-28 17:08 | 12-28 17:08 | fallback of the batch: fresh MCP measurements |
| `ci-trim` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52710367083) | 12-30 08:17 | 12-30 08:17 | fallback of the batch: CI cuts |
| `code-alerts` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52697175833) | 12-30 06:45 | 12-30 06:45 | CodeQL alerts no fixer covers, with GitHub's autofix |
| `codeowners` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52700901894) | 12-30 07:12 | 12-30 07:12 | fallback of the batch: code owners |
| `deploy-event` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52708013907) | 12-30 08:02 | 12-30 08:02 | fallback of the batch: deploy again after a token change |
| `deploy-workflow` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52565804414) | 12-29 16:38 | 12-29 16:38 | fallback of the batch: the shared deploy |
| `ensure-endowment` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52710381835) | 12-30 08:18 | 12-30 08:18 | turns the endowment check on in the pilot repositories |
| `flisk-files` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52316959901) | 12-28 14:37 | 12-28 14:37 | writes the example repositories' Dockerfiles again |
| `open-source` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52702581812) | 12-30 07:23 | 12-30 07:23 | adds a missing licence, and topics and a description where there are none |
| `promote` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52313958302) | 12-28 14:20 | 12-28 14:20 | proposes which guard may block |
| `safe-deploy` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52702240872) | 12-30 07:21 | 12-30 07:21 | fallback of the batch: roll back a broken deploy |

## Jobs that work on open pull requests

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `board-agent` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/46327804715) | 11-30 00:15 | 11-30 00:15 | an agent works on an issue when someone presses assign |
| `directory-sync` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52305088038) | 12-28 13:29 | 12-28 13:29 | turns the Claude directory's findings into issues and fixes |
| `merge-green` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52710452066) | 12-30 08:18 | 12-30 08:18 | merges agent, Dependabot and org pull requests that are green |
| `pr-conflicts` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52710415737) | 12-30 08:18 | 12-30 08:18 | resolves conflicts on our own branches |
| `contributor-merged` | [⚪ nothing to do](https://github.com/flisk-sh/gel/actions/runs/52702270884) | 12-30 07:21 | - | thanks a contributor after a merge |

## Jobs that watch and report

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `ledger` | [🔴 failing](https://github.com/flisk-sh/gel/actions/runs/52301968444) 4 times in a row | 12-28 13:10 | 12-28 12:56 | nothing: the ledger is switched off (ADR 0121) |
| `day-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52674873438) | 12-30 03:55 | 12-30 03:55 | runs every repository's tests as if it were a later day |
| `fix-report` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52664480748) | 12-30 02:38 | 12-30 02:38 | writes this page and the fixers' numbers |
| `heartbeat` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52710276337) | 12-30 08:17 | 12-30 08:17 | starts the merge job when GitHub's schedule is late |
| `menu-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52686978098) | 12-30 05:28 | 12-30 05:28 | opens the side menu of every site in a browser, signed in and out |
| `needs-you` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52684918232) | 12-30 05:12 | 12-30 05:12 | the morning list for the owner |
| `nightly-coverage` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52699656584) | 12-30 07:03 | 12-30 07:03 | starts the MCP autofix again where the night missed a repository |
| `north-star-measure` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52316709912) | 12-28 14:35 | 12-28 14:35 | measures GEL's own goal |
| `open-issues` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52696760553) | 12-30 06:42 | 12-30 06:42 | lists issues an agent can take |
| `person-deletes-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52710408514) | 12-30 08:18 | 12-30 08:18 | alarm when many people's data is deleted |
| `pr-causes` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52342454726) | 12-28 16:59 | 12-28 16:59 | why pull requests got stuck, each week |
| `quota-gate` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52712607012) | 12-30 08:32 | 12-30 08:32 | bot check on a site whose traffic jumps |
| `quota-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52705748250) | 12-30 07:46 | 12-30 07:46 | alarm before the Workers request limit |
| `red-defaults` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52702255970) | 12-30 07:21 | 12-30 07:21 | lists repositories whose main is red |
| `ruleset-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52707316236) | 12-30 07:57 | 12-30 07:57 | checks that main still requires its checks |
| `schedule-watchdog` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52712602225) | 12-30 08:32 | 12-30 08:32 | starts scheduled jobs GitHub skipped, and watches the merge job |
| `site-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52700363705) | 12-30 07:08 | 12-30 07:08 | opens every live site in a browser and checks its sitemap |
| `sonar-parity` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52315039996) | 12-28 14:26 | 12-28 14:26 | SonarCloud rules GEL misses |
| `startup-failures` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52708059903) | 12-30 08:02 | 12-30 08:02 | alarm for workflows GitHub refused to start |
| `trace-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52695404523) | 12-30 06:32 | 12-30 06:32 | turns error groups from Traces into reverts and fix-list entries |
| `keep-report` | ⚪ not run yet | - | - | each month, which checks may go |

## GEL's own repository

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `auto-release` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52695066035) | 12-30 06:29 | 12-30 06:29 | releases GEL |
| `ci` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52702269401) | 12-30 07:21 | 12-30 07:21 | tests GEL |
| `dogfood` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52702269668) | 12-30 07:21 | 12-30 07:21 | runs the guards on GEL |
| `flisk-ci` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52702269923) | 12-30 07:21 | 12-30 07:21 | dependency review and CodeQL for GEL |
| `ledger-deploy` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52601639869) | 12-29 19:57 | 12-29 19:57 | deploys the ledger, which answers that it is switched off |
| `meta-eval` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52674889740) | 12-30 03:56 | 12-30 03:56 | checks each night that the guards are still right |
| `move-v1` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52695154794) | 12-30 06:30 | 12-30 06:30 | moves the v1 tag after a release |
| `site-deploy` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52689568373) | 12-30 05:48 | 12-30 05:48 | deploys gel.flisk.si |

## The states

- **failing**: the job's last finished run failed. **late**: its schedule passed and it did not run. **never ran**: older than 8 days and no run, or the workflow is missing.
- **stuck**: a pull request is open for 24 hours or more, or has a conflict. **waits for you**: by design a person merges it.
- **delivers nothing**: the guard has findings, and the fixer opened no pull request.
- **waits for the batch**: the guard has findings, and this fixer has no pull request of its own. The next `pin` change brings the fix to each repository.
- **stopped**: the fixer merged what it could. Findings are left and nothing merged for 48 hours: the rest needs a person or a better rule.
- **works**: something merged. **started**: opened, not merged yet. **nothing to do**: no findings and no pull request.

What goes in the batch and why: [ADR 0039](https://github.com/flisk-sh/gel/blob/main/docs/adr/0039-what-goes-in-the-batch-and-one-page-that-shows-every-job.md). What each fixer found over 30 days: [fix-report.md](fix-report.md).
