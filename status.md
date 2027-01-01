# What GEL is doing

Written 2027-01-01 14:37 UTC from GitHub, by `scripts/status.mjs`. Pull requests are the open ones, and those opened in the last 7 days.

**6 things need a fix, 0 wait for you, 5 stopped with 477 findings left, 106 fine.** Problems are at the top of each table.

## Goes in the batch

One pull request per repository (`gel/batch`) carries all of these. 1065 opened, 725 of them with one change only.

| Change | State | Merged in a batch | Merged alone | Closed | Open | Last merge | Look at |
|---|---|---|---|---|---|---|---|
| `bench-refresh` | ✅ works | 11 | 72 | 0 | 0 | 12-31 16:41 |  |
| `ci-trim` | ✅ works | 0 | 3 | 0 | 0 | 01-01 08:45 |  |
| `codeowners` | ✅ works | 1 | 3 | 0 | 0 | 12-26 12:52 |  |
| `dependabot-alerts` | ✅ works | 5 | 7 | 0 | 0 | 12-31 20:18 |  |
| `every-site` | ✅ works | 10 | 0 | 0 | 0 | 01-01 08:14 |  |
| `game-list` | ✅ works | 1 | 0 | 0 | 0 | 12-31 13:23 |  |
| `icons` | ✅ works | 12 | 0 | 0 | 0 | 12-29 17:15 |  |
| `install-deps` | ✅ works | 18 | 0 | 0 | 0 | 12-26 13:58 |  |
| `menu` | ✅ works | 2 | 0 | 0 | 0 | 12-27 23:52 |  |
| `pin` | ✅ works | 947 | 0 | 1 | 1 | 01-01 13:38 |  |
| `portal-kit` | ✅ works | 29 | 0 | 0 | 0 | 01-01 08:25 |  |
| `principles` | ✅ works | 365 | 0 | 1 | 0 | 01-01 08:25 |  |
| `shared-pages` | ✅ works | 2 | 0 | 0 | 0 | 12-28 07:37 |  |
| `site-chrome` | ✅ works | 2 | 0 | 1 | 0 | 12-29 19:59 |  |
| `sitemap` | ✅ works | 15 | 0 | 0 | 0 | 12-29 22:06 |  |
| `sync-retry` | ✅ works | 11 | 0 | 0 | 0 | 12-31 07:24 |  |
| `template-tags` | ✅ works | 8 | 0 | 0 | 0 | 12-30 07:32 |  |
| `tool-list` | ✅ works | 3 | 0 | 0 | 0 | 12-31 13:23 |  |
| `deploy-event` | ⚪ nothing to do | 0 | 0 | 0 | 0 | - |  |
| `deploy-workflow` | ⚪ nothing to do | 0 | 0 | 0 | 0 | - |  |
| `mcp-probe` | ⚪ nothing to do | 0 | 0 | 0 | 0 | - |  |
| `safe-deploy` | ⚪ nothing to do | 0 | 0 | 0 | 0 | - |  |
| `service-jwt` | ⚪ nothing to do | 0 | 0 | 0 | 0 | - |  |
| `third-party-hosts` | ⚪ nothing to do | 0 | 0 | 0 | 0 | - |  |

## Does not go in the batch

Each has a pull request of its own, so one that fails holds back nothing else and one revert undoes it.

| Change | State | Who merges | Findings left | Merged | Closed | Open | Last merge | Look at |
|---|---|---|---|---|---|---|---|---|
| `directory-policy` | 🔴 delivers nothing | GEL | 1146 | 0 | 0 | 0 | - |  |
| `docker-hardening` | 🔴 delivers nothing | GEL | 42 | 0 | 0 | 0 | - |  |
| `frozen-install` | 🔴 delivers nothing | GEL | 19 | 0 | 0 | 0 | - |  |
| `install-ignore-scripts` | 🔴 delivers nothing | GEL | 2 | 0 | 0 | 0 | - |  |
| `shell-install-scripts` | 🔴 delivers nothing | GEL | 7 | 0 | 0 | 0 | - |  |
| `curl-https-only` | 🟠 stopped | GEL | 41 | 2 | 0 | 0 | 12-28 15:28 |  |
| `mixed-words` | 🟠 stopped | GEL | 5 | 5 | 2 | 0 | 12-30 12:10 |  |
| `package-metadata` | 🟠 stopped | GEL | 424 | 1 | 0 | 0 | 12-25 01:28 |  |
| `stale-lockfile` | 🟠 stopped | GEL | 4 | 1 | 0 | 0 | 12-27 11:34 |  |
| `wrangler-observability` | 🟠 stopped | GEL | 3 | 1 | 0 | 0 | 12-29 00:37 |  |
| `crawl-trap` | ✅ works | a person | 0 | 1 | 1 | 0 | 12-25 20:37 |  |
| `dependabot-config` | ✅ works | GEL | 10 | 4 | 0 | 0 | 01-01 07:15 |  |
| `dependabot-lockfile` | ✅ works | GEL | 0 | 3 | 0 | 0 | 12-31 19:29 |  |
| `event-key` | ✅ works | GEL | 0 | 2 | 0 | 0 | 12-31 19:11 |  |
| `file-url-path` | ✅ works | GEL | 2 | 17 | 1 | 0 | 01-01 01:28 |  |
| `flisk-files` | ✅ works | GEL | - | 4 | 0 | 0 | 12-28 06:00 |  |
| `found` | ✅ works | GEL | - | 5 | 0 | 2 | 12-31 16:20 |  |
| `found, drafts` | ✅ works | a person | - | 1 | 0 | 0 | 12-30 21:44 |  |
| `html-sanitization` | ✅ works | GEL | 197 | 2 | 0 | 0 | 12-31 02:27 |  |
| `main-input-autofocus` | ✅ works | GEL | 0 | 4 | 0 | 0 | 12-31 10:35 |  |
| `mcp-server` | ✅ works | GEL | 0 | 2 | 0 | 0 | 12-28 13:31 |  |
| `path-outside` | ✅ works | a person | 0 | 3 | 0 | 0 | 12-27 01:54 |  |
| `privacy-page` | ✅ works | GEL | 1 | 19 | 6 | 0 | 12-31 17:31 |  |
| `promote-mcp-server` | ✅ works | GEL | - | 18 | 0 | 0 | 01-01 13:20 |  |
| `redundant-npm-install` | ✅ works | GEL | 0 | 1 | 0 | 0 | 12-26 00:38 |  |
| `security-txt-expiry` | ✅ works | a person | 0 | 2 | 0 | 0 | 12-28 13:12 |  |
| `shared-files` | 🟢 waits for the batch | GEL | 1 | 0 | 0 | 0 | - |  |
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
| `autofix` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53149285479) | 01-01 14:06 | 01-01 14:06 | runs the guard fixers, one pull request per fixer and repository |
| `batch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53142441700) | 01-01 13:04 | 01-01 13:04 | puts every pending org change of a repository in one pull request |
| `bench-move` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53106972461) | 01-01 07:28 | 01-01 07:28 | moves a root bench/ folder to docs/bench/ |
| `bench-refresh` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52984950754) | 12-31 14:49 | 12-31 14:49 | fallback of the batch: fresh MCP measurements |
| `ci-trim` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53113255228) | 01-01 08:29 | 01-01 08:29 | fallback of the batch: CI cuts |
| `code-alerts` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53102110925) | 01-01 06:42 | 01-01 06:42 | CodeQL alerts no fixer covers, with GitHub's autofix |
| `codeowners` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53105389362) | 01-01 07:13 | 01-01 07:13 | fallback of the batch: code owners |
| `dependabot-alerts` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53140521263) | 01-01 12:46 | 01-01 12:46 | fallback of the batch: Dependabot alerts |
| `deploy-event` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53110043866) | 01-01 07:58 | 01-01 07:58 | fallback of the batch: deploy again after a token change |
| `deploy-workflow` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53116361097) | 01-01 08:59 | 01-01 08:59 | fallback of the batch: the shared deploy |
| `ensure-endowment` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53111653433) | 01-01 08:14 | 01-01 08:14 | turns the endowment check on in the pilot repositories |
| `flisk-files` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52316959901) | 12-28 14:37 | 12-28 14:37 | writes the example repositories' Dockerfiles again |
| `found` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53105400853) | 01-01 07:13 | 01-01 07:13 | adds what Ranker found to the awesome lists, after a check |
| `open-source` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53106998394) | 01-01 07:28 | 01-01 07:28 | adds a missing licence, and topics and a description where there are none |
| `promote` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52313958302) | 12-28 14:20 | 12-28 14:20 | proposes which guard may block |
| `safe-deploy` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53144195862) | 01-01 13:20 | 01-01 13:20 | fallback of the batch: roll back a broken deploy |

## Jobs that work on open pull requests

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `board-agent` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/46327804715) | 11-30 00:15 | 11-30 00:15 | an agent works on an issue when someone presses assign |
| `directory-sync` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52305088038) | 12-28 13:29 | 12-28 13:29 | turns the Claude directory's findings into issues and fixes |
| `merge-green` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53152757611) | 01-01 14:36 | 01-01 14:36 | merges agent, Dependabot and org pull requests that are green |
| `pr-conflicts` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53150258595) | 01-01 14:14 | 01-01 14:14 | resolves conflicts on our own branches |
| `contributor-merged` | [⚪ nothing to do](https://github.com/flisk-sh/gel/actions/runs/53150259369) | 01-01 14:14 | - | thanks a contributor after a merge |

## Jobs that watch and report

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `ledger` | [🔴 failing](https://github.com/flisk-sh/gel/actions/runs/52301968444) 4 times in a row | 12-28 13:10 | 12-28 12:56 | nothing: the ledger is switched off (ADR 0121) |
| `day-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53131499653) | 01-01 11:23 | 01-01 11:23 | runs every repository's tests as if it were a later day |
| `fix-report` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53116054178) | 01-01 08:56 | 01-01 08:56 | writes this page and the fixers' numbers |
| `heartbeat` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53150999985) | 01-01 14:20 | 01-01 14:20 | starts the merge job when GitHub's schedule is late |
| `keep-report` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53141000449) | 01-01 12:51 | 01-01 12:51 | each month, which checks may go |
| `menu-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53143579219) | 01-01 13:14 | 01-01 13:14 | opens the side menu of every site in a browser, signed in and out |
| `needs-you` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53142625438) | 01-01 13:06 | 01-01 13:06 | the morning list for the owner |
| `nightly-coverage` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53144171224) | 01-01 13:20 | 01-01 13:20 | starts the MCP autofix again where the night missed a repository |
| `north-star-measure` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52316709912) | 12-28 14:35 | 12-28 14:35 | measures GEL's own goal |
| `open-issues` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53142465630) | 01-01 13:04 | 01-01 13:04 | lists issues an agent can take |
| `person-deletes-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53147557625) | 01-01 13:50 | 01-01 13:50 | alarm when many people's data is deleted |
| `pr-causes` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52342454726) | 12-28 16:59 | 12-28 16:59 | why pull requests got stuck, each week |
| `quota-gate` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53152763958) | 01-01 14:36 | 01-01 14:36 | bot check on a site whose traffic jumps |
| `quota-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53150990893) | 01-01 14:20 | 01-01 14:20 | alarm before the Workers request limit |
| `red-defaults` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53151081655) | 01-01 14:21 | 01-01 14:21 | lists repositories whose main is red |
| `ruleset-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53150318523) | 01-01 14:15 | 01-01 14:15 | checks that main still requires its checks |
| `schedule-watchdog` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53152760779) | 01-01 14:36 | 01-01 14:36 | starts scheduled jobs GitHub skipped, and watches the merge job |
| `site-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53144200449) | 01-01 13:20 | 01-01 13:20 | opens every live site in a browser and checks its sitemap |
| `sonar-parity` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52315039996) | 12-28 14:26 | 12-28 14:26 | SonarCloud rules GEL misses |
| `startup-failures` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53110067053) | 01-01 07:59 | 01-01 07:59 | alarm for workflows GitHub refused to start |
| `trace-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53152871934) | 01-01 14:37 | 01-01 14:37 | turns error groups from Traces into reverts and fix-list entries |

## GEL's own repository

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `auto-release` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53148386515) | 01-01 13:58 | 01-01 13:58 | releases GEL |
| `ci` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53150258651) | 01-01 14:14 | 01-01 14:14 | tests GEL |
| `dogfood` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53150258788) | 01-01 14:14 | 01-01 14:14 | runs the guards on GEL |
| `flisk-ci` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53150258837) | 01-01 14:14 | 01-01 14:14 | dependency review and CodeQL for GEL |
| `ledger-deploy` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52601639869) | 12-29 19:57 | 12-29 19:57 | deploys the ledger, which answers that it is switched off |
| `meta-eval` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53130239253) | 01-01 11:11 | 01-01 11:11 | checks each night that the guards are still right |
| `move-v1` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/53137442231) | 01-01 12:19 | 01-01 12:19 | moves the v1 tag after a release |
| `site-deploy` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52979730159) | 12-31 14:14 | 12-31 14:14 | deploys gel.flisk.si |

## The states

- **failing**: the job's last finished run failed. **late**: its schedule passed and it did not run. **never ran**: older than 8 days and no run, or the workflow is missing.
- **stuck**: a pull request is open for 24 hours or more, or has a conflict. **waits for you**: by design a person merges it.
- **delivers nothing**: the guard has findings, and the fixer opened no pull request.
- **waits for the batch**: the guard has findings, and this fixer has no pull request of its own. The next `pin` change brings the fix to each repository.
- **stopped**: the fixer merged what it could. Findings are left and nothing merged for 48 hours: the rest needs a person or a better rule.
- **works**: something merged. **started**: opened, not merged yet. **nothing to do**: no findings and no pull request.

What goes in the batch and why: [ADR 0039](https://github.com/flisk-sh/gel/blob/main/docs/adr/0039-what-goes-in-the-batch-and-one-page-that-shows-every-job.md). What each fixer found over 30 days: [fix-report.md](fix-report.md).
