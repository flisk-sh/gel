# What GEL is doing

Written 2026-12-31 08:27 UTC from GitHub, by `scripts/status.mjs`. Pull requests are the open ones, and those opened in the last 7 days.

**12 things need a fix, 0 wait for you, 4 stopped with 470 findings left, 101 fine.** Problems are at the top of each table.

## Goes in the batch

One pull request per repository (`gel/batch`) carries all of these. 1023 opened, 731 of them with one change only.

| Change | State | Merged in a batch | Merged alone | Closed | Open | Last merge | Look at |
|---|---|---|---|---|---|---|---|
| `bench-refresh` | 🔴 stuck | 17 | 78 | 0 | 7 | 12-31 07:28 | [search#200](https://redirect.github.com/flisk-sh/search/pull/200), [flisk-cli#1569](https://redirect.github.com/flisk-sh/flisk-cli/pull/1569), [run-my-agents#564](https://redirect.github.com/flisk-sh/run-my-agents/pull/564), [real-package#59](https://redirect.github.com/flisk-sh/real-package/pull/59), [pin-check#59](https://redirect.github.com/flisk-sh/pin-check/pull/59), [readme-score#202](https://redirect.github.com/flisk-sh/readme-score/pull/202), 1 more |
| `pin` | 🔴 stuck | 869 | 0 | 1 | 6 | 12-31 07:26 | [search#200](https://redirect.github.com/flisk-sh/search/pull/200), [flisk-cli#1569](https://redirect.github.com/flisk-sh/flisk-cli/pull/1569) |
| `portal-kit` | 🔴 stuck | 24 | 0 | 0 | 1 | 12-30 07:47 | [search#200](https://redirect.github.com/flisk-sh/search/pull/200) |
| `principles` | 🔴 stuck | 311 | 0 | 1 | 1 | 12-31 07:26 | [search#200](https://redirect.github.com/flisk-sh/search/pull/200) |
| `ci-trim` | ✅ works | 0 | 2 | 0 | 0 | 12-30 12:00 |  |
| `codeowners` | ✅ works | 1 | 3 | 0 | 0 | 12-26 12:52 |  |
| `dependabot-alerts` | ✅ works | 4 | 7 | 0 | 0 | 12-31 05:06 |  |
| `every-site` | ✅ works | 8 | 0 | 0 | 0 | 12-30 07:31 |  |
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
| `directory-policy` | 🔴 delivers nothing | GEL | 1146 | 0 | 0 | 0 | - |  |
| `docker-hardening` | 🔴 delivers nothing | GEL | 754 | 0 | 0 | 0 | - |  |
| `frozen-install` | 🔴 delivers nothing | GEL | 18 | 0 | 0 | 0 | - |  |
| `install-ignore-scripts` | 🔴 delivers nothing | GEL | 1 | 0 | 0 | 0 | - |  |
| `privacy-page` | 🔴 stuck | GEL | 2 | 17 | 5 | 2 | 12-28 14:17 | [skill-news#51](https://redirect.github.com/flisk-sh/skill-news/pull/51), [account#58](https://redirect.github.com/flisk-sh/account/pull/58) |
| `shell-install-scripts` | 🔴 delivers nothing | GEL | 7 | 0 | 0 | 0 | - |  |
| `curl-https-only` | 🟠 stopped | GEL | 40 | 4 | 0 | 0 | 12-28 15:28 |  |
| `package-metadata` | 🟠 stopped | GEL | 423 | 12 | 0 | 0 | 12-25 01:28 |  |
| `stale-lockfile` | 🟠 stopped | GEL | 4 | 1 | 0 | 0 | 12-27 11:34 |  |
| `wrangler-observability` | 🟠 stopped | GEL | 3 | 13 | 1 | 0 | 12-29 00:37 |  |
| `code-alerts, known kinds` | ✅ works | GEL | - | 1 | 0 | 0 | 12-24 16:01 |  |
| `crawl-trap` | ✅ works | a person | 0 | 1 | 1 | 0 | 12-25 20:37 |  |
| `dependabot-config` | ✅ works | GEL | 10 | 22 | 0 | 0 | 12-31 01:37 |  |
| `dependabot-lockfile` | ✅ works | GEL | 0 | 2 | 0 | 0 | 12-30 12:45 |  |
| `event-key` | ✅ works | GEL | 1 | 1 | 0 | 0 | 12-31 07:09 |  |
| `file-url-path` | ✅ works | GEL | 3 | 16 | 1 | 0 | 12-31 07:27 |  |
| `flisk-files` | ✅ works | GEL | - | 4 | 0 | 0 | 12-28 06:00 |  |
| `found` | ✅ works | GEL | - | 2 | 0 | 2 | 12-30 21:43 |  |
| `found, drafts` | ✅ works | a person | - | 1 | 0 | 0 | 12-30 21:44 |  |
| `html-sanitization` | ✅ works | GEL | 176 | 2 | 0 | 0 | 12-31 02:27 |  |
| `main-input-autofocus` | ✅ works | GEL | 2 | 3 | 0 | 1 | 12-30 12:46 |  |
| `mcp-server` | ✅ works | GEL | 0 | 2 | 0 | 0 | 12-28 13:31 |  |
| `mixed-words` | ✅ works | GEL | 5 | 5 | 2 | 0 | 12-30 12:10 |  |
| `path-outside` | ✅ works | a person | 0 | 3 | 0 | 0 | 12-27 01:54 |  |
| `promote-mcp-server` | ✅ works | GEL | - | 17 | 0 | 0 | 12-28 21:56 |  |
| `redundant-npm-install` | ✅ works | GEL | 0 | 2 | 0 | 0 | 12-26 00:38 |  |
| `security-txt-expiry` | ✅ works | a person | 0 | 2 | 0 | 0 | 12-28 13:12 |  |
| `shared-files` | 🟢 waits for the batch | GEL | 5 | 0 | 0 | 0 | - |  |
| `sonar-patterns` | ✅ works | GEL | 107 | 27 | 0 | 0 | 12-31 01:17 |  |
| `vite-client-types` | ✅ works | GEL | 0 | 1 | 0 | 0 | 12-27 23:28 |  |
| `workflow-checkout-safety` | ✅ works | GEL | 1 | 1 | 0 | 0 | 12-31 07:09 |  |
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
| `deploy-workflow` | [🔴 failing](https://github.com/flisk-sh/gel/actions/runs/52790113763) | 12-30 16:19 | 12-30 09:03 | fallback of the batch: the shared deploy |
| `autofix` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52928083378) | 12-31 08:03 | 12-31 08:03 | runs the guard fixers, one pull request per fixer and repository |
| `batch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52920243271) | 12-31 07:02 | 12-31 07:02 | puts every pending org change of a repository in one pull request |
| `bench-move` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52923183297) | 12-31 07:24 | 12-31 07:24 | moves a root bench/ folder to docs/bench/ |
| `bench-refresh` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52921186378) | 12-31 07:09 | 12-31 07:09 | fallback of the batch: fresh MCP measurements |
| `ci-trim` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52781968601) | 12-30 15:34 | 12-30 15:34 | fallback of the batch: CI cuts |
| `code-alerts` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52919270632) | 12-31 06:54 | 12-31 06:54 | CodeQL alerts no fixer covers, with GitHub's autofix |
| `codeowners` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52923194358) | 12-31 07:24 | 12-31 07:24 | fallback of the batch: code owners |
| `dependabot-alerts` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52904240432) | 12-31 04:51 | 12-31 04:51 | fallback of the batch: Dependabot alerts |
| `deploy-event` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52927117747) | 12-31 07:55 | 12-31 07:55 | fallback of the batch: deploy again after a token change |
| `ensure-endowment` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52931195044) | 12-31 08:26 | 12-31 08:26 | turns the endowment check on in the pilot repositories |
| `flisk-files` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52316959901) | 12-28 14:37 | 12-28 14:37 | writes the example repositories' Dockerfiles again |
| `found` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52923214651) | 12-31 07:25 | 12-31 07:25 | adds what Ranker found to the awesome lists, after a check |
| `open-source` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52923238208) | 12-31 07:25 | 12-31 07:25 | adds a missing licence, and topics and a description where there are none |
| `promote` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52313958302) | 12-28 14:20 | 12-28 14:20 | proposes which guard may block |
| `safe-deploy` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52923394915) | 12-31 07:26 | 12-31 07:26 | fallback of the batch: roll back a broken deploy |

## Jobs that work on open pull requests

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `board-agent` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/46327804715) | 11-30 00:15 | 11-30 00:15 | an agent works on an issue when someone presses assign |
| `directory-sync` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52305088038) | 12-28 13:29 | 12-28 13:29 | turns the Claude directory's findings into issues and fixes |
| `merge-green` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52929045088) | 12-31 08:10 | 12-31 08:10 | merges agent, Dependabot and org pull requests that are green |
| `pr-conflicts` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52925156276) | 12-31 07:40 | 12-31 07:40 | resolves conflicts on our own branches |
| `contributor-merged` | [⚪ nothing to do](https://github.com/flisk-sh/gel/actions/runs/52883362416) | 12-31 02:03 | - | thanks a contributor after a merge |

## Jobs that watch and report

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `ledger` | [🔴 failing](https://github.com/flisk-sh/gel/actions/runs/52301968444) 4 times in a row | 12-28 13:10 | 12-28 12:56 | nothing: the ledger is switched off (ADR 0121) |
| `day-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52898535457) | 12-31 04:04 | 12-31 04:04 | runs every repository's tests as if it were a later day |
| `fix-report` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52887062426) | 12-31 02:32 | 12-31 02:32 | writes this page and the fixers' numbers |
| `heartbeat` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52929055603) | 12-31 08:10 | 12-31 08:10 | starts the merge job when GitHub's schedule is late |
| `menu-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52907965138) | 12-31 05:21 | 12-31 05:21 | opens the side menu of every site in a browser, signed in and out |
| `needs-you` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52907971505) | 12-31 05:21 | 12-31 05:21 | the morning list for the owner |
| `nightly-coverage` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52920938001) | 12-31 07:07 | 12-31 07:07 | starts the MCP autofix again where the night missed a repository |
| `north-star-measure` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52316709912) | 12-28 14:35 | 12-28 14:35 | measures GEL's own goal |
| `open-issues` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52917269707) | 12-31 06:38 | 12-31 06:38 | lists issues an agent can take |
| `person-deletes-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52931227767) | 12-31 08:26 | 12-31 08:26 | alarm when many people's data is deleted |
| `pr-causes` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52342454726) | 12-28 16:59 | 12-28 16:59 | why pull requests got stuck, each week |
| `quota-gate` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52931138932) | 12-31 08:25 | 12-31 08:25 | bot check on a site whose traffic jumps |
| `quota-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52925162435) | 12-31 07:40 | 12-31 07:40 | alarm before the Workers request limit |
| `red-defaults` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52923636772) | 12-31 07:28 | 12-31 07:28 | lists repositories whose main is red |
| `ruleset-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52927148733) | 12-31 07:55 | 12-31 07:55 | checks that main still requires its checks |
| `schedule-watchdog` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52931135609) | 12-31 08:25 | 12-31 08:25 | starts scheduled jobs GitHub skipped, and watches the merge job |
| `site-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52921489491) | 12-31 07:11 | 12-31 07:11 | opens every live site in a browser and checks its sitemap |
| `sonar-parity` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52315039996) | 12-28 14:26 | 12-28 14:26 | SonarCloud rules GEL misses |
| `startup-failures` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52927156507) | 12-31 07:55 | 12-31 07:55 | alarm for workflows GitHub refused to start |
| `trace-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52916949374) | 12-31 06:35 | 12-31 06:35 | turns error groups from Traces into reverts and fix-list entries |
| `keep-report` | ⚪ not run yet | - | - | each month, which checks may go |

## GEL's own repository

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `auto-release` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52915387293) | 12-31 06:23 | 12-31 06:23 | releases GEL |
| `ci` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52883361268) | 12-31 02:03 | 12-31 02:03 | tests GEL |
| `dogfood` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52883361509) | 12-31 02:03 | 12-31 02:03 | runs the guards on GEL |
| `flisk-ci` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52883361595) | 12-31 02:03 | 12-31 02:03 | dependency review and CodeQL for GEL |
| `ledger-deploy` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52601639869) | 12-29 19:57 | 12-29 19:57 | deploys the ledger, which answers that it is switched off |
| `meta-eval` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52896680089) | 12-31 03:49 | 12-31 03:49 | checks each night that the guards are still right |
| `move-v1` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52897242248) | 12-31 03:54 | 12-31 03:54 | moves the v1 tag after a release |
| `site-deploy` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52859845368) | 12-30 23:12 | 12-30 23:12 | deploys gel.flisk.si |

## The states

- **failing**: the job's last finished run failed. **late**: its schedule passed and it did not run. **never ran**: older than 8 days and no run, or the workflow is missing.
- **stuck**: a pull request is open for 24 hours or more, or has a conflict. **waits for you**: by design a person merges it.
- **delivers nothing**: the guard has findings, and the fixer opened no pull request.
- **waits for the batch**: the guard has findings, and this fixer has no pull request of its own. The next `pin` change brings the fix to each repository.
- **stopped**: the fixer merged what it could. Findings are left and nothing merged for 48 hours: the rest needs a person or a better rule.
- **works**: something merged. **started**: opened, not merged yet. **nothing to do**: no findings and no pull request.

What goes in the batch and why: [ADR 0039](https://github.com/flisk-sh/gel/blob/main/docs/adr/0039-what-goes-in-the-batch-and-one-page-that-shows-every-job.md). What each fixer found over 30 days: [fix-report.md](fix-report.md).
