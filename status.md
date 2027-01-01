# What GEL is doing

Written 2027-01-01 02:37 UTC from GitHub, by `scripts/status.mjs`. Pull requests are the open ones, and those opened in the last 7 days.

**32 things need a fix, 0 wait for you, 4 stopped with 471 findings left, 81 fine.** Problems are at the top of each table.

## Goes in the batch

One pull request per repository (`gel/batch`) carries all of these. 990 opened, 675 of them with one change only.

| Change | State | Merged in a batch | Merged alone | Closed | Open | Last merge | Look at |
|---|---|---|---|---|---|---|---|
| `bench-refresh` | 🔴 failing | 11 | 72 | 0 | 0 | 12-31 16:41 |  |
| `ci-trim` | 🔴 failing | 0 | 2 | 0 | 0 | 12-30 12:00 |  |
| `codeowners` | 🔴 failing | 1 | 3 | 0 | 0 | 12-26 12:52 |  |
| `dependabot-alerts` | 🔴 failing | 5 | 7 | 0 | 0 | 12-31 20:18 |  |
| `deploy-event` | 🔴 failing | 0 | 0 | 0 | 0 | - |  |
| `deploy-workflow` | 🔴 failing | 0 | 0 | 0 | 0 | - |  |
| `every-site` | 🔴 failing | 9 | 0 | 0 | 0 | 12-31 13:20 |  |
| `game-list` | 🔴 failing | 1 | 0 | 0 | 0 | 12-31 13:23 |  |
| `icons` | 🔴 failing | 12 | 0 | 0 | 0 | 12-29 17:15 |  |
| `install-deps` | 🔴 failing | 18 | 0 | 0 | 0 | 12-26 13:58 |  |
| `mcp-probe` | 🔴 failing | 0 | 0 | 0 | 0 | - |  |
| `menu` | 🔴 failing | 2 | 0 | 0 | 0 | 12-27 23:52 |  |
| `pin` | 🔴 failing | 873 | 0 | 1 | 0 | 01-01 01:34 |  |
| `portal-kit` | 🔴 failing | 27 | 0 | 0 | 0 | 12-31 16:41 |  |
| `principles` | 🔴 failing | 340 | 0 | 1 | 0 | 12-31 20:38 |  |
| `safe-deploy` | 🔴 failing | 0 | 0 | 0 | 0 | - |  |
| `service-jwt` | 🔴 failing | 0 | 0 | 0 | 0 | - |  |
| `shared-pages` | 🔴 failing | 2 | 0 | 0 | 0 | 12-28 07:37 |  |
| `site-chrome` | 🔴 failing | 2 | 0 | 1 | 0 | 12-29 19:59 |  |
| `sitemap` | 🔴 failing | 15 | 0 | 0 | 0 | 12-29 22:06 |  |
| `sync-retry` | 🔴 failing | 11 | 0 | 0 | 0 | 12-31 07:24 |  |
| `template-tags` | 🔴 failing | 8 | 0 | 0 | 0 | 12-30 07:32 |  |
| `third-party-hosts` | 🔴 failing | 0 | 0 | 0 | 0 | - |  |
| `tool-list` | 🔴 failing | 3 | 0 | 0 | 0 | 12-31 13:23 |  |

## Does not go in the batch

Each has a pull request of its own, so one that fails holds back nothing else and one revert undoes it.

| Change | State | Who merges | Findings left | Merged | Closed | Open | Last merge | Look at |
|---|---|---|---|---|---|---|---|---|
| `directory-policy` | 🔴 delivers nothing | GEL | 1146 | 0 | 0 | 0 | - |  |
| `docker-hardening` | 🔴 delivers nothing | GEL | 754 | 0 | 0 | 0 | - |  |
| `frozen-install` | 🔴 delivers nothing | GEL | 18 | 0 | 0 | 0 | - |  |
| `install-ignore-scripts` | 🔴 delivers nothing | GEL | 1 | 0 | 0 | 0 | - |  |
| `shared-files` | 🔴 failing | GEL | 1 | 0 | 0 | 0 | - |  |
| `shell-install-scripts` | 🔴 delivers nothing | GEL | 7 | 0 | 0 | 0 | - |  |
| `curl-https-only` | 🟠 stopped | GEL | 40 | 2 | 0 | 0 | 12-28 15:28 |  |
| `package-metadata` | 🟠 stopped | GEL | 424 | 1 | 0 | 0 | 12-25 01:28 |  |
| `stale-lockfile` | 🟠 stopped | GEL | 4 | 1 | 0 | 0 | 12-27 11:34 |  |
| `wrangler-observability` | 🟠 stopped | GEL | 3 | 1 | 0 | 0 | 12-29 00:37 |  |
| `crawl-trap` | ✅ works | a person | 0 | 1 | 1 | 0 | 12-25 20:37 |  |
| `dependabot-config` | ✅ works | GEL | 10 | 3 | 0 | 0 | 12-31 01:37 |  |
| `dependabot-lockfile` | ✅ works | GEL | 0 | 3 | 0 | 0 | 12-31 19:29 |  |
| `event-key` | ✅ works | GEL | 0 | 2 | 0 | 0 | 12-31 19:11 |  |
| `file-url-path` | ✅ works | GEL | 4 | 17 | 1 | 0 | 01-01 01:28 |  |
| `flisk-files` | ✅ works | GEL | - | 4 | 0 | 0 | 12-28 06:00 |  |
| `found` | ✅ works | GEL | - | 5 | 0 | 0 | 12-31 16:20 |  |
| `found, drafts` | ✅ works | a person | - | 1 | 0 | 0 | 12-30 21:44 |  |
| `html-sanitization` | ✅ works | GEL | 197 | 2 | 0 | 0 | 12-31 02:27 |  |
| `main-input-autofocus` | ✅ works | GEL | 0 | 4 | 0 | 0 | 12-31 10:35 |  |
| `mcp-server` | ✅ works | GEL | 0 | 2 | 0 | 0 | 12-28 13:31 |  |
| `mixed-words` | ✅ works | GEL | 5 | 5 | 2 | 0 | 12-30 12:10 |  |
| `path-outside` | ✅ works | a person | 0 | 3 | 0 | 0 | 12-27 01:54 |  |
| `privacy-page` | ✅ works | GEL | 2 | 19 | 6 | 0 | 12-31 17:31 |  |
| `promote-mcp-server` | ✅ works | GEL | - | 17 | 0 | 0 | 12-28 21:56 |  |
| `redundant-npm-install` | ✅ works | GEL | 0 | 1 | 0 | 0 | 12-26 00:38 |  |
| `security-txt-expiry` | ✅ works | a person | 0 | 2 | 0 | 0 | 12-28 13:12 |  |
| `sonar-patterns` | ✅ works | GEL | 117 | 3 | 0 | 0 | 12-31 01:17 |  |
| `vite-client-types` | ✅ works | GEL | 0 | 1 | 0 | 0 | 12-27 23:28 |  |
| `workflow-checkout-safety` | ✅ works | GEL | 0 | 1 | 0 | 0 | 12-31 07:09 |  |
| `bench-move` | ⚪ nothing to do | GEL | - | 0 | 0 | 0 | - |  |
| `code-alerts, drafts` | ⚪ nothing to do | a person | - | 0 | 3 | 0 | - |  |
| `code-alerts, known kinds` | ⚪ nothing to do | GEL | - | 0 | 0 | 0 | - |  |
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
| `batch` | [🔴 failing](https://github.com/flisk-sh/gel/actions/runs/53066430598) | 01-01 01:03 | 12-31 20:03 | puts every pending org change of a repository in one pull request |
| `autofix` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53073369906) | 01-01 02:05 | 01-01 02:05 | runs the guard fixers, one pull request per fixer and repository |
| `bench-move` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52985778120) | 12-31 14:55 | 12-31 14:55 | moves a root bench/ folder to docs/bench/ |
| `bench-refresh` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52984950754) | 12-31 14:49 | 12-31 14:49 | fallback of the batch: fresh MCP measurements |
| `ci-trim` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52993134487) | 12-31 15:44 | 12-31 15:44 | fallback of the batch: CI cuts |
| `code-alerts` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52981987583) | 12-31 14:29 | 12-31 14:29 | CodeQL alerts no fixer covers, with GitHub's autofix |
| `codeowners` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52985433687) | 12-31 14:53 | 12-31 14:53 | fallback of the batch: code owners |
| `dependabot-alerts` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53068735539) | 01-01 01:23 | 01-01 01:23 | fallback of the batch: Dependabot alerts |
| `deploy-event` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52989601927) | 12-31 15:20 | 12-31 15:20 | fallback of the batch: deploy again after a token change |
| `deploy-workflow` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53000349963) | 12-31 16:33 | 12-31 16:33 | fallback of the batch: the shared deploy |
| `ensure-endowment` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52993103947) | 12-31 15:44 | 12-31 15:44 | turns the endowment check on in the pilot repositories |
| `flisk-files` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52316959901) | 12-28 14:37 | 12-28 14:37 | writes the example repositories' Dockerfiles again |
| `found` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52985524354) | 12-31 14:53 | 12-31 14:53 | adds what Ranker found to the awesome lists, after a check |
| `open-source` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52985998232) | 12-31 14:57 | 12-31 14:57 | adds a missing licence, and topics and a description where there are none |
| `promote` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52313958302) | 12-28 14:20 | 12-28 14:20 | proposes which guard may block |
| `safe-deploy` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53068341138) | 01-01 01:20 | 01-01 01:20 | fallback of the batch: roll back a broken deploy |

## Jobs that work on open pull requests

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `board-agent` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/46327804715) | 11-30 00:15 | 11-30 00:15 | an agent works on an issue when someone presses assign |
| `directory-sync` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52305088038) | 12-28 13:29 | 12-28 13:29 | turns the Claude directory's findings into issues and fixes |
| `merge-green` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53075064842) | 01-01 02:20 | 01-01 02:20 | merges agent, Dependabot and org pull requests that are green |
| `pr-conflicts` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53070680780) | 01-01 01:40 | 01-01 01:40 | resolves conflicts on our own branches |
| `contributor-merged` | [⚪ nothing to do](https://github.com/flisk-sh/gel/actions/runs/53042075983) | 12-31 21:35 | - | thanks a contributor after a merge |

## Jobs that watch and report

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `ledger` | [🔴 failing](https://github.com/flisk-sh/gel/actions/runs/52301968444) 4 times in a row | 12-28 13:10 | 12-28 12:56 | nothing: the ledger is switched off (ADR 0121) |
| `day-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52954502208) | 12-31 11:14 | 12-31 11:14 | runs every repository's tests as if it were a later day |
| `fix-report` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53035342431) | 12-31 20:43 | 12-31 20:43 | writes this page and the fixers' numbers |
| `heartbeat` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53075074250) | 01-01 02:20 | 01-01 02:20 | starts the merge job when GitHub's schedule is late |
| `menu-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52966955124) | 12-31 12:44 | 12-31 12:44 | opens the side menu of every site in a browser, signed in and out |
| `needs-you` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52966125125) | 12-31 12:38 | 12-31 12:38 | the morning list for the owner |
| `nightly-coverage` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53068319523) | 01-01 01:20 | 01-01 01:20 | starts the MCP autofix again where the night missed a repository |
| `north-star-measure` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52316709912) | 12-28 14:35 | 12-28 14:35 | measures GEL's own goal |
| `open-issues` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53066450751) | 01-01 01:03 | 01-01 01:03 | lists issues an agent can take |
| `person-deletes-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53073816873) | 01-01 02:09 | 01-01 02:09 | alarm when many people's data is deleted |
| `pr-causes` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52342454726) | 12-28 16:59 | 12-28 16:59 | why pull requests got stuck, each week |
| `quota-gate` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53076749702) | 01-01 02:35 | 01-01 02:35 | bot check on a site whose traffic jumps |
| `quota-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53070686002) | 01-01 01:40 | 01-01 01:40 | alarm before the Workers request limit |
| `red-defaults` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53074371683) | 01-01 02:14 | 01-01 02:14 | lists repositories whose main is red |
| `ruleset-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53071733507) | 01-01 01:50 | 01-01 01:50 | checks that main still requires its checks |
| `schedule-watchdog` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53076747204) | 01-01 02:35 | 01-01 02:35 | starts scheduled jobs GitHub skipped, and watches the merge job |
| `site-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53068345426) | 01-01 01:20 | 01-01 01:20 | opens every live site in a browser and checks its sitemap |
| `sonar-parity` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52315039996) | 12-28 14:26 | 12-28 14:26 | SonarCloud rules GEL misses |
| `startup-failures` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52989221684) | 12-31 15:18 | 12-31 15:18 | alarm for workflows GitHub refused to start |
| `trace-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53072356054) | 01-01 01:56 | 01-01 01:56 | turns error groups from Traces into reverts and fix-list entries |
| `keep-report` | ⚪ not run yet | - | - | each month, which checks may go |

## GEL's own repository

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `auto-release` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53061048325) | 01-01 00:17 | 01-01 00:17 | releases GEL |
| `ci` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53042075536) | 12-31 21:35 | 12-31 21:35 | tests GEL |
| `dogfood` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53042075328) | 12-31 21:35 | 12-31 21:35 | runs the guards on GEL |
| `flisk-ci` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53042075660) | 12-31 21:35 | 12-31 21:35 | dependency review and CodeQL for GEL |
| `ledger-deploy` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52601639869) | 12-29 19:57 | 12-29 19:57 | deploys the ledger, which answers that it is switched off |
| `meta-eval` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52953025829) | 12-31 11:04 | 12-31 11:04 | checks each night that the guards are still right |
| `move-v1` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53051280816) | 12-31 22:51 | 12-31 22:51 | moves the v1 tag after a release |
| `site-deploy` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52979730159) | 12-31 14:14 | 12-31 14:14 | deploys gel.flisk.si |

## The states

- **failing**: the job's last finished run failed. **late**: its schedule passed and it did not run. **never ran**: older than 8 days and no run, or the workflow is missing.
- **stuck**: a pull request is open for 24 hours or more, or has a conflict. **waits for you**: by design a person merges it.
- **delivers nothing**: the guard has findings, and the fixer opened no pull request.
- **waits for the batch**: the guard has findings, and this fixer has no pull request of its own. The next `pin` change brings the fix to each repository.
- **stopped**: the fixer merged what it could. Findings are left and nothing merged for 48 hours: the rest needs a person or a better rule.
- **works**: something merged. **started**: opened, not merged yet. **nothing to do**: no findings and no pull request.

What goes in the batch and why: [ADR 0039](https://github.com/flisk-sh/gel/blob/main/docs/adr/0039-what-goes-in-the-batch-and-one-page-that-shows-every-job.md). What each fixer found over 30 days: [fix-report.md](fix-report.md).
