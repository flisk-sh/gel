# What GEL is doing

Written 2026-12-31 14:35 UTC from GitHub, by `scripts/status.mjs`. Pull requests are the open ones, and those opened in the last 7 days.

**11 things need a fix, 0 wait for you, 4 stopped with 471 findings left, 102 fine.** Problems are at the top of each table.

## Goes in the batch

One pull request per repository (`gel/batch`) carries all of these. 1048 opened, 737 of them with one change only.

| Change | State | Merged in a batch | Merged alone | Closed | Open | Last merge | Look at |
|---|---|---|---|---|---|---|---|
| `bench-refresh` | 🔴 stuck | 18 | 80 | 0 | 6 | 12-31 14:28 | [search#200](https://redirect.github.com/flisk-sh/search/pull/200), [run-my-agents#564](https://redirect.github.com/flisk-sh/run-my-agents/pull/564), [real-package#59](https://redirect.github.com/flisk-sh/real-package/pull/59), [pin-check#59](https://redirect.github.com/flisk-sh/pin-check/pull/59), [readme-score#202](https://redirect.github.com/flisk-sh/readme-score/pull/202), [partners#109](https://redirect.github.com/flisk-sh/partners/pull/109) |
| `pin` | 🔴 stuck | 898 | 0 | 1 | 2 | 12-31 14:22 | [search#200](https://redirect.github.com/flisk-sh/search/pull/200) |
| `portal-kit` | 🔴 stuck | 26 | 0 | 0 | 1 | 12-31 13:25 | [search#200](https://redirect.github.com/flisk-sh/search/pull/200) |
| `principles` | 🔴 stuck | 329 | 0 | 1 | 1 | 12-31 13:25 | [search#200](https://redirect.github.com/flisk-sh/search/pull/200) |
| `ci-trim` | ✅ works | 0 | 2 | 0 | 0 | 12-30 12:00 |  |
| `codeowners` | ✅ works | 1 | 3 | 0 | 0 | 12-26 12:52 |  |
| `dependabot-alerts` | ✅ works | 4 | 7 | 0 | 0 | 12-31 05:06 |  |
| `every-site` | ✅ works | 9 | 0 | 0 | 0 | 12-31 13:20 |  |
| `game-list` | ✅ works | 1 | 0 | 0 | 0 | 12-31 13:23 |  |
| `icons` | ✅ works | 31 | 0 | 0 | 0 | 12-29 17:15 |  |
| `install-deps` | ✅ works | 18 | 0 | 0 | 0 | 12-26 13:58 |  |
| `menu` | ✅ works | 2 | 0 | 0 | 0 | 12-27 23:52 |  |
| `safe-deploy` | ✅ works | 1 | 1 | 0 | 0 | 12-24 19:42 |  |
| `service-jwt` | ✅ works | 11 | 0 | 0 | 0 | 12-24 20:36 |  |
| `shared-pages` | ✅ works | 2 | 0 | 0 | 0 | 12-28 07:37 |  |
| `site-chrome` | ✅ works | 2 | 0 | 1 | 0 | 12-29 19:59 |  |
| `sitemap` | ✅ works | 15 | 0 | 0 | 0 | 12-29 22:06 |  |
| `sync-retry` | ✅ works | 11 | 0 | 0 | 0 | 12-31 07:24 |  |
| `template-tags` | ✅ works | 8 | 0 | 0 | 0 | 12-30 07:32 |  |
| `tool-list` | ✅ works | 3 | 0 | 0 | 0 | 12-31 13:23 |  |
| `deploy-event` | ⚪ nothing to do | 0 | 0 | 0 | 0 | - |  |
| `deploy-workflow` | ⚪ nothing to do | 0 | 0 | 0 | 0 | - |  |
| `mcp-probe` | ⚪ nothing to do | 0 | 0 | 0 | 0 | - |  |
| `third-party-hosts` | ⚪ nothing to do | 0 | 0 | 0 | 0 | - |  |

## Does not go in the batch

Each has a pull request of its own, so one that fails holds back nothing else and one revert undoes it.

| Change | State | Who merges | Findings left | Merged | Closed | Open | Last merge | Look at |
|---|---|---|---|---|---|---|---|---|
| `directory-policy` | 🔴 delivers nothing | GEL | 1146 | 0 | 0 | 0 | - |  |
| `docker-hardening` | 🔴 delivers nothing | GEL | 754 | 0 | 0 | 0 | - |  |
| `frozen-install` | 🔴 delivers nothing | GEL | 18 | 0 | 0 | 0 | - |  |
| `install-ignore-scripts` | 🔴 delivers nothing | GEL | 1 | 0 | 0 | 0 | - |  |
| `privacy-page` | 🔴 stuck | GEL | 2 | 17 | 5 | 2 | 12-28 14:17 | [skill-news#51](https://redirect.github.com/flisk-sh/skill-news/pull/51), [account#58](https://redirect.github.com/flisk-sh/account/pull/58) |
| `shell-install-scripts` | 🔴 delivers nothing | GEL | 7 | 0 | 0 | 0 | - |  |
| `curl-https-only` | 🟠 stopped | GEL | 40 | 4 | 0 | 0 | 12-28 15:28 |  |
| `package-metadata` | 🟠 stopped | GEL | 424 | 12 | 0 | 0 | 12-25 01:28 |  |
| `stale-lockfile` | 🟠 stopped | GEL | 4 | 1 | 0 | 0 | 12-27 11:34 |  |
| `wrangler-observability` | 🟠 stopped | GEL | 3 | 13 | 1 | 0 | 12-29 00:37 |  |
| `code-alerts, known kinds` | ✅ works | GEL | - | 1 | 0 | 0 | 12-24 16:01 |  |
| `crawl-trap` | ✅ works | a person | 0 | 1 | 1 | 0 | 12-25 20:37 |  |
| `dependabot-config` | ✅ works | GEL | 10 | 22 | 0 | 0 | 12-31 01:37 |  |
| `dependabot-lockfile` | ✅ works | GEL | 0 | 2 | 0 | 0 | 12-30 12:45 |  |
| `event-key` | ✅ works | GEL | 0 | 1 | 0 | 0 | 12-31 07:09 |  |
| `file-url-path` | ✅ works | GEL | 2 | 16 | 1 | 0 | 12-31 07:27 |  |
| `flisk-files` | ✅ works | GEL | - | 4 | 0 | 0 | 12-28 06:00 |  |
| `found` | ✅ works | GEL | - | 3 | 0 | 1 | 12-31 10:34 |  |
| `found, drafts` | ✅ works | a person | - | 1 | 0 | 0 | 12-30 21:44 |  |
| `html-sanitization` | ✅ works | GEL | 197 | 2 | 0 | 0 | 12-31 02:27 |  |
| `main-input-autofocus` | ✅ works | GEL | 0 | 4 | 0 | 0 | 12-31 10:35 |  |
| `mcp-server` | ✅ works | GEL | 0 | 2 | 0 | 0 | 12-28 13:31 |  |
| `mixed-words` | ✅ works | GEL | 5 | 5 | 2 | 0 | 12-30 12:10 |  |
| `path-outside` | ✅ works | a person | 0 | 3 | 0 | 0 | 12-27 01:54 |  |
| `promote-mcp-server` | ✅ works | GEL | - | 17 | 0 | 0 | 12-28 21:56 |  |
| `redundant-npm-install` | ✅ works | GEL | 0 | 2 | 0 | 0 | 12-26 00:38 |  |
| `security-txt-expiry` | ✅ works | a person | 0 | 2 | 0 | 0 | 12-28 13:12 |  |
| `shared-files` | 🟢 waits for the batch | GEL | 3 | 0 | 0 | 0 | - |  |
| `sonar-patterns` | ✅ works | GEL | 117 | 27 | 0 | 0 | 12-31 01:17 |  |
| `vite-client-types` | ✅ works | GEL | 0 | 1 | 0 | 0 | 12-27 23:28 |  |
| `workflow-checkout-safety` | ✅ works | GEL | 0 | 1 | 0 | 0 | 12-31 07:09 |  |
| `bench-move` | ⚪ nothing to do | GEL | - | 0 | 0 | 0 | - |  |
| `code-alerts, drafts` | ⚪ nothing to do | a person | - | 0 | 3 | 0 | - |  |
| `crawl-loop` | ⚪ nothing to do | GEL | 0 | 0 | 1 | 0 | - |  |
| `endowment` | ⚪ nothing to do | GEL | - | 0 | 0 | 0 | - |  |
| `open-source` | ⚪ nothing to do | GEL | - | 0 | 0 | 0 | - |  |
| `path-split` | ⚪ nothing to do | GEL | 0 | 0 | 0 | 0 | - |  |
| `pinned-actions` | ⚪ nothing to do | GEL | 0 | 0 | 0 | 0 | - |  |
| `promote-guards` | ⚪ nothing to do | a person | - | 0 | 0 | 0 | - |  |
| `workflow-global-install` | ⚪ nothing to do | GEL | 0 | 0 | 0 | 0 | - |  |
| `workflow-job-permissions` | ⚪ nothing to do | GEL | 0 | 0 | 0 | 0 | - |  |
| `workflow-pipe-to-shell` | ⚪ nothing to do | GEL | 0 | 0 | 0 | 0 | - |  |
| `workflow-timeouts` | ⚪ nothing to do | GEL | 0 | 0 | 0 | 0 | - |  |

## Jobs that open pull requests

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `autofix` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52977041437) | 12-31 13:55 | 12-31 13:55 | runs the guard fixers, one pull request per fixer and repository |
| `batch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52980670405) | 12-31 14:20 | 12-31 14:20 | puts every pending org change of a repository in one pull request |
| `bench-move` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52923183297) | 12-31 07:24 | 12-31 07:24 | moves a root bench/ folder to docs/bench/ |
| `bench-refresh` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52981356200) | 12-31 14:25 | 12-31 14:25 | fallback of the batch: fresh MCP measurements |
| `ci-trim` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52931178928) | 12-31 08:26 | 12-31 08:26 | fallback of the batch: CI cuts |
| `code-alerts` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52981987583) | 12-31 14:29 | 12-31 14:29 | CodeQL alerts no fixer covers, with GitHub's autofix |
| `codeowners` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52923194358) | 12-31 07:24 | 12-31 07:24 | fallback of the batch: code owners |
| `dependabot-alerts` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52963196231) | 12-31 12:18 | 12-31 12:18 | fallback of the batch: Dependabot alerts |
| `deploy-event` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52927117747) | 12-31 07:55 | 12-31 07:55 | fallback of the batch: deploy again after a token change |
| `deploy-workflow` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52937454280) | 12-31 09:12 | 12-31 09:12 | fallback of the batch: the shared deploy |
| `ensure-endowment` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52931195044) | 12-31 08:26 | 12-31 08:26 | turns the endowment check on in the pilot repositories |
| `flisk-files` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52316959901) | 12-28 14:37 | 12-28 14:37 | writes the example repositories' Dockerfiles again |
| `found` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52923214651) | 12-31 07:25 | 12-31 07:25 | adds what Ranker found to the awesome lists, after a check |
| `open-source` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52923238208) | 12-31 07:25 | 12-31 07:25 | adds a missing licence, and topics and a description where there are none |
| `promote` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52313958302) | 12-28 14:20 | 12-28 14:20 | proposes which guard may block |
| `safe-deploy` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52971657093) | 12-31 13:18 | 12-31 13:18 | fallback of the batch: roll back a broken deploy |

## Jobs that work on open pull requests

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `board-agent` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/46327804715) | 11-30 00:15 | 11-30 00:15 | an agent works on an issue when someone presses assign |
| `directory-sync` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52305088038) | 12-28 13:29 | 12-28 13:29 | turns the Claude directory's findings into issues and fixes |
| `merge-green` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52982684367) | 12-31 14:34 | 12-31 14:34 | merges agent, Dependabot and org pull requests that are green |
| `pr-conflicts` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52979729728) | 12-31 14:14 | 12-31 14:14 | resolves conflicts on our own branches |
| `contributor-merged` | [⚪ nothing to do](https://github.com/flisk-sh/gel/actions/runs/52979730606) | 12-31 14:14 | - | thanks a contributor after a merge |

## Jobs that watch and report

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `ledger` | [🔴 failing](https://github.com/flisk-sh/gel/actions/runs/52301968444) 4 times in a row | 12-28 13:10 | 12-28 12:56 | nothing: the ledger is switched off (ADR 0121) |
| `day-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52954502208) | 12-31 11:14 | 12-31 11:14 | runs every repository's tests as if it were a later day |
| `fix-report` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52933105671) | 12-31 08:40 | 12-31 08:40 | writes this page and the fixers' numbers |
| `heartbeat` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52980430758) | 12-31 14:18 | 12-31 14:18 | starts the merge job when GitHub's schedule is late |
| `menu-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52966955124) | 12-31 12:44 | 12-31 12:44 | opens the side menu of every site in a browser, signed in and out |
| `needs-you` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52966125125) | 12-31 12:38 | 12-31 12:38 | the morning list for the owner |
| `nightly-coverage` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52971633200) | 12-31 13:17 | 12-31 13:17 | starts the MCP autofix again where the night missed a repository |
| `north-star-measure` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52316709912) | 12-28 14:35 | 12-28 14:35 | measures GEL's own goal |
| `open-issues` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52969458827) | 12-31 13:02 | 12-31 13:02 | lists issues an agent can take |
| `person-deletes-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52979601507) | 12-31 14:13 | 12-31 14:13 | alarm when many people's data is deleted |
| `pr-causes` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52342454726) | 12-28 16:59 | 12-28 16:59 | why pull requests got stuck, each week |
| `quota-gate` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52982691746) | 12-31 14:34 | 12-31 14:34 | bot check on a site whose traffic jumps |
| `quota-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52976062371) | 12-31 13:48 | 12-31 13:48 | alarm before the Workers request limit |
| `red-defaults` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52973873952) | 12-31 13:33 | 12-31 13:33 | lists repositories whose main is red |
| `ruleset-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52979770325) | 12-31 14:14 | 12-31 14:14 | checks that main still requires its checks |
| `schedule-watchdog` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52982688313) | 12-31 14:34 | 12-31 14:34 | starts scheduled jobs GitHub skipped, and watches the merge job |
| `site-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52971661527) | 12-31 13:18 | 12-31 13:18 | opens every live site in a browser and checks its sitemap |
| `sonar-parity` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52315039996) | 12-28 14:26 | 12-28 14:26 | SonarCloud rules GEL misses |
| `startup-failures` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52927156507) | 12-31 07:55 | 12-31 07:55 | alarm for workflows GitHub refused to start |
| `trace-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52982143269) | 12-31 14:30 | 12-31 14:30 | turns error groups from Traces into reverts and fix-list entries |
| `keep-report` | ⚪ not run yet | - | - | each month, which checks may go |

## GEL's own repository

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `auto-release` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52973305503) | 12-31 13:29 | 12-31 13:29 | releases GEL |
| `ci` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52979729782) | 12-31 14:14 | 12-31 14:14 | tests GEL |
| `dogfood` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52979730134) | 12-31 14:14 | 12-31 14:14 | runs the guards on GEL |
| `flisk-ci` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52979730156) | 12-31 14:14 | 12-31 14:14 | dependency review and CodeQL for GEL |
| `ledger-deploy` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52601639869) | 12-29 19:57 | 12-29 19:57 | deploys the ledger, which answers that it is switched off |
| `meta-eval` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52953025829) | 12-31 11:04 | 12-31 11:04 | checks each night that the guards are still right |
| `move-v1` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52963283479) | 12-31 12:18 | 12-31 12:18 | moves the v1 tag after a release |
| `site-deploy` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52979730159) | 12-31 14:14 | 12-31 14:14 | deploys gel.flisk.si |

## The states

- **failing**: the job's last finished run failed. **late**: its schedule passed and it did not run. **never ran**: older than 8 days and no run, or the workflow is missing.
- **stuck**: a pull request is open for 24 hours or more, or has a conflict. **waits for you**: by design a person merges it.
- **delivers nothing**: the guard has findings, and the fixer opened no pull request.
- **waits for the batch**: the guard has findings, and this fixer has no pull request of its own. The next `pin` change brings the fix to each repository.
- **stopped**: the fixer merged what it could. Findings are left and nothing merged for 48 hours: the rest needs a person or a better rule.
- **works**: something merged. **started**: opened, not merged yet. **nothing to do**: no findings and no pull request.

What goes in the batch and why: [ADR 0039](https://github.com/flisk-sh/gel/blob/main/docs/adr/0039-what-goes-in-the-batch-and-one-page-that-shows-every-job.md). What each fixer found over 30 days: [fix-report.md](fix-report.md).
