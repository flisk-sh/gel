# What GEL is doing

Written 2026-12-24 19:42 UTC from GitHub, by `scripts/status.mjs`. Pull requests are the open ones, and those opened in the last 7 days.

**1 thing needs a fix, 1 waits for you, 3 stopped with 327 findings left, 82 fine.** Problems are at the top of each table.

## Goes in the batch

One pull request per repository (`gel/batch`) carries all of these. 592 opened, 485 of them with one change only.

| Change | State | Merged in a batch | Merged alone | Closed | Open | Last merge | Look at |
|---|---|---|---|---|---|---|---|
| `bench-refresh` | ✅ works | 8 | 63 | 0 | 0 | 12-24 19:23 |  |
| `ci-trim` | ✅ works | 6 | 94 | 2 | 0 | 12-24 01:04 |  |
| `codeowners` | ✅ works | 0 | 8 | 0 | 0 | 12-20 19:01 |  |
| `dependabot-alerts` | ✅ works | 0 | 16 | 1 | 0 | 12-23 00:36 |  |
| `deploy-event` | ✅ works | 0 | 15 | 0 | 0 | 12-19 23:57 |  |
| `deploy-workflow` | ✅ works | 0 | 14 | 1 | 0 | 12-21 17:13 |  |
| `icons` | ✅ works | 27 | 0 | 0 | 0 | 12-24 19:25 |  |
| `mcp-probe` | ✅ works | 0 | 14 | 0 | 0 | 12-20 23:55 |  |
| `pin` | ✅ works | 480 | 1005 | 58 | 9 | 12-24 19:41 |  |
| `principles` | ✅ works | 11 | 0 | 0 | 9 | 12-24 19:42 |  |
| `safe-deploy` | ✅ works | 5 | 53 | 4 | 0 | 12-24 19:42 |  |
| `shared-pages` | ✅ works | 29 | 0 | 0 | 0 | 12-23 15:36 |  |
| `site-chrome` | ✅ works | 37 | 0 | 0 | 0 | 12-24 00:23 |  |
| `third-party-hosts` | ✅ works | 9 | 0 | 6 | 0 | 12-22 22:38 |  |

## Does not go in the batch

Each has a pull request of its own, so one that fails holds back nothing else and one revert undoes it.

| Change | State | Who merges | Findings left | Merged | Closed | Open | Last merge | Look at |
|---|---|---|---|---|---|---|---|---|
| `shared-files` | 🔴 delivers nothing | GEL | 4 | 0 | 0 | 0 | - |  |
| `wrangler-observability` | 🟡 waits for you | a person | 21 | 18 | 0 | 2 | 12-24 19:24 | [library#47](https://redirect.github.com/flisk-sh/library/pull/47), [maps#91](https://redirect.github.com/flisk-sh/maps/pull/91) |
| `frozen-install` | 🟠 stopped | GEL | 165 | 4 | 3 | 0 | 12-20 23:42 |  |
| `html-sanitization` | 🟠 stopped | GEL | 161 | 28 | 1 | 0 | 12-22 00:00 |  |
| `install-ignore-scripts` | 🟠 stopped | GEL | 1 | 39 | 1 | 0 | 12-22 06:49 |  |
| `bench-move` | ✅ works | GEL | - | 29 | 0 | 0 | 12-21 10:26 |  |
| `code-alerts, drafts` | ✅ works | a person | - | 2 | 21 | 0 | 12-22 16:28 |  |
| `code-alerts, known kinds` | ✅ works | GEL | - | 13 | 2 | 0 | 12-24 16:01 |  |
| `curl-https-only` | ✅ works | GEL | 39 | 21 | 0 | 0 | 12-24 01:35 |  |
| `dependabot-config` | ✅ works | GEL | 16 | 67 | 0 | 0 | 12-24 01:44 |  |
| `directory-policy` | ✅ works | GEL | 1144 | 10 | 0 | 0 | 12-24 01:11 |  |
| `docker-hardening` | ✅ works | GEL | 527 | 33 | 1 | 0 | 12-22 21:04 |  |
| `endowment` | ✅ works | GEL | - | 14 | 0 | 0 | 12-21 18:00 |  |
| `flisk-files` | ✅ works | GEL | - | 5 | 0 | 0 | 12-23 00:41 |  |
| `mcp-server` | ✅ works | GEL | 0 | 22 | 0 | 0 | 12-21 21:48 |  |
| `package-metadata` | ✅ works | GEL | 420 | 41 | 0 | 0 | 12-24 01:47 |  |
| `privacy-page` | ✅ works | GEL | 0 | 73 | 2 | 0 | 12-24 16:24 |  |
| `redundant-npm-install` | ✅ works | GEL | 0 | 1 | 0 | 0 | 12-24 15:30 |  |
| `shell-install-scripts` | ✅ works | GEL | 6 | 21 | 0 | 0 | 12-23 21:17 |  |
| `sonar-patterns` | ✅ works | GEL | 110 | 34 | 0 | 0 | 12-24 16:24 |  |
| `vite-client-types` | ✅ works | GEL | 0 | 3 | 0 | 0 | 12-22 11:13 |  |
| `workflow-checkout-safety` | ✅ works | GEL | 0 | 1 | 0 | 0 | 12-20 19:56 |  |
| `workflow-global-install` | ✅ works | GEL | 0 | 16 | 0 | 0 | 12-22 11:57 |  |
| `workflow-job-permissions` | ✅ works | GEL | 0 | 17 | 0 | 0 | 12-23 21:09 |  |
| `workflow-pipe-to-shell` | ✅ works | GEL | 0 | 7 | 0 | 0 | 12-22 01:50 |  |
| `workflow-timeouts` | ✅ works | GEL | 0 | 27 | 0 | 0 | 12-23 23:34 |  |
| `crawl-loop` | ⚪ nothing to do | GEL | 0 | 0 | 0 | 0 | - |  |
| `crawl-trap` | ⚪ nothing to do | a person | 0 | 0 | 0 | 0 | - |  |
| `pinned-actions` | ⚪ nothing to do | GEL | 0 | 0 | 0 | 0 | - |  |
| `promote-guards` | ⚪ nothing to do | a person | - | 0 | 0 | 0 | - |  |
| `promote-mcp-server` | ⚪ nothing to do | GEL | - | 0 | 0 | 0 | - |  |

## Jobs that open pull requests

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `autofix` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51648533704) | 12-24 18:59 | 12-24 18:59 | runs the guard fixers, one pull request per fixer and repository |
| `batch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51627568309) | 12-24 16:44 | 12-24 16:44 | puts every pending org change of a repository in one pull request |
| `bench-move` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51604214018) | 12-24 14:25 | 12-24 14:25 | moves a root bench/ folder to docs/bench/ |
| `bench-refresh` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51602603596) | 12-24 14:15 | 12-24 14:15 | fallback of the batch: fresh MCP measurements |
| `ci-trim` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51611214538) | 12-24 15:06 | 12-24 15:06 | fallback of the batch: CI cuts |
| `code-alerts` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51598354344) | 12-24 13:50 | 12-24 13:50 | CodeQL alerts no fixer covers, with GitHub's autofix |
| `codeowners` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51603433152) | 12-24 14:20 | 12-24 14:20 | fallback of the batch: code owners |
| `dependabot-alerts` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51646177428) | 12-24 18:43 | 12-24 18:43 | fallback of the batch: Dependabot alerts |
| `deploy-event` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51608950519) | 12-24 14:53 | 12-24 14:53 | fallback of the batch: deploy again after a token change |
| `deploy-workflow` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51617952137) | 12-24 15:46 | 12-24 15:46 | fallback of the batch: the shared deploy |
| `ensure-endowment` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51611201121) | 12-24 15:06 | 12-24 15:06 | turns the endowment check on in the pilot repositories |
| `flisk-files` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51210184311) | 12-23 00:38 | 12-23 00:38 | writes the example repositories' Dockerfiles again |
| `promote` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/50806058131) | 12-21 13:00 | 12-21 13:00 | proposes which guard may block |
| `safe-deploy` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51652120939) | 12-24 19:22 | 12-24 19:22 | fallback of the batch: roll back a broken deploy |

## Jobs that work on open pull requests

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `board-agent` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/46327804715) | 11-30 00:15 | 11-30 00:15 | an agent works on an issue when someone presses assign |
| `directory-sync` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/50549735616) | 12-19 22:46 | 12-19 22:46 | turns the Claude directory's findings into issues and fixes |
| `merge-green` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51652001085) | 12-24 19:22 | 12-24 19:22 | merges agent, Dependabot and org pull requests that are green |
| `pr-conflicts` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51633962374) | 12-24 17:24 | 12-24 17:24 | resolves conflicts on our own branches |
| `contributor-merged` | [⚪ nothing to do](https://github.com/flisk-sh/gel/actions/runs/51633396786) | 12-24 17:21 | - | thanks a contributor after a merge |

## Jobs that watch and report

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `fix-report` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51628252464) | 12-24 16:49 | 12-24 16:49 | writes this page and the fixers' numbers |
| `heartbeat` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51652009269) | 12-24 19:22 | 12-24 19:22 | starts the merge job when GitHub's schedule is late |
| `needs-you` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51579193466) | 12-24 11:51 | 12-24 11:51 | the morning list for the owner |
| `nightly-coverage` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51650013544) | 12-24 19:08 | 12-24 19:08 | starts the MCP autofix again where the night missed a repository |
| `north-star-measure` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/50809160842) | 12-21 13:17 | 12-21 13:17 | measures GEL's own goal |
| `open-issues` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51647450789) | 12-24 18:51 | 12-24 18:51 | lists issues an agent can take |
| `person-deletes-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51597948935) | 12-24 13:47 | 12-24 13:47 | alarm when many people's data is deleted |
| `quota-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51654416701) | 12-24 19:38 | 12-24 19:38 | alarm before the Workers request limit |
| `red-defaults` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51652110453) | 12-24 19:22 | 12-24 19:22 | lists repositories whose main is red |
| `ruleset-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51655039015) | 12-24 19:42 | 12-24 19:42 | checks that main still requires its checks |
| `schedule-watchdog` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51654342455) | 12-24 19:37 | 12-24 19:37 | starts scheduled jobs GitHub skipped |
| `site-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51650225514) | 12-24 19:10 | 12-24 19:10 | opens every live site in a browser |
| `sonar-parity` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/50807193189) | 12-21 13:06 | 12-21 13:06 | SonarCloud rules GEL misses |
| `startup-failures` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51608712614) | 12-24 14:52 | 12-24 14:52 | alarm for workflows GitHub refused to start |
| `trace-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51647496691) | 12-24 18:51 | 12-24 18:51 | turns error groups from Traces into reverts and fix-list entries |
| `pr-causes` | ⚪ not run yet | - | - | why pull requests got stuck, each week |

## GEL's own repository

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `auto-release` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51642775380) | 12-24 18:21 | 12-24 18:21 | releases GEL |
| `ci` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51633395569) | 12-24 17:21 | 12-24 17:21 | tests GEL |
| `dogfood` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51633395754) | 12-24 17:21 | 12-24 17:21 | runs the guards on GEL |
| `flisk-ci` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51633395989) | 12-24 17:21 | 12-24 17:21 | dependency review and CodeQL for GEL |
| `meta-eval` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51565639078) | 12-24 10:28 | 12-24 10:28 | checks each night that the guards are still right |
| `move-v1` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51642881914) | 12-24 18:21 | 12-24 18:21 | moves the v1 tag after a release |
| `site-deploy` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51480285074) | 12-24 01:13 | 12-24 01:13 | deploys gel.flisk.si |

## The states

- **failing**: the job's last finished run failed. **late**: its schedule passed and it did not run. **never ran**: older than 8 days and no run, or the workflow is missing.
- **stuck**: a pull request is open for 24 hours or more, or has a conflict. **waits for you**: by design a person merges it.
- **delivers nothing**: the guard has findings, and the fixer opened no pull request.
- **stopped**: the fixer merged what it could. Findings are left and nothing merged for 48 hours: the rest needs a person or a better rule.
- **works**: something merged. **started**: opened, not merged yet. **nothing to do**: no findings and no pull request.

What goes in the batch and why: [ADR 0039](https://github.com/flisk-sh/gel/blob/main/docs/adr/0039-what-goes-in-the-batch-and-one-page-that-shows-every-job.md). What each fixer found over 30 days: [fix-report.md](fix-report.md).
