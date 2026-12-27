# What GEL is doing

Written 2026-12-27 03:00 UTC from GitHub, by `scripts/status.mjs`. Pull requests are the open ones, and those opened in the last 7 days.

**1 thing needs a fix, 0 wait for you, 10 stopped with 2450 findings left, 89 fine.** Problems are at the top of each table.

## Goes in the batch

One pull request per repository (`gel/batch`) carries all of these. 939 opened, 748 of them with one change only.

| Change | State | Merged in a batch | Merged alone | Closed | Open | Last merge | Look at |
|---|---|---|---|---|---|---|---|
| `bench-refresh` | ✅ works | 8 | 57 | 0 | 0 | 12-24 19:23 |  |
| `ci-trim` | ✅ works | 6 | 94 | 2 | 0 | 12-24 01:04 |  |
| `codeowners` | ✅ works | 1 | 4 | 0 | 0 | 12-26 12:52 |  |
| `dependabot-alerts` | ✅ works | 1 | 16 | 1 | 0 | 12-27 02:43 |  |
| `deploy-workflow` | ✅ works | 0 | 14 | 1 | 0 | 12-21 17:13 |  |
| `every-site` | ✅ works | 3 | 0 | 0 | 0 | 12-26 22:41 |  |
| `icons` | ✅ works | 38 | 0 | 0 | 0 | 12-27 01:36 |  |
| `install-deps` | ✅ works | 18 | 0 | 0 | 0 | 12-26 13:58 |  |
| `mcp-probe` | ✅ works | 0 | 14 | 0 | 0 | 12-20 23:55 |  |
| `pin` | ✅ works | 731 | 660 | 58 | 0 | 12-27 01:51 |  |
| `principles` | ✅ works | 143 | 0 | 0 | 0 | 12-26 17:26 |  |
| `safe-deploy` | ✅ works | 5 | 53 | 4 | 0 | 12-24 19:42 |  |
| `service-jwt` | ✅ works | 11 | 0 | 0 | 0 | 12-24 20:36 |  |
| `shared-pages` | ✅ works | 30 | 0 | 0 | 0 | 12-25 07:30 |  |
| `site-chrome` | ✅ works | 37 | 0 | 0 | 0 | 12-24 00:23 |  |
| `sitemap` | ✅ works | 13 | 0 | 0 | 0 | 12-26 12:36 |  |
| `sync-retry` | ✅ works | 10 | 0 | 0 | 0 | 12-26 17:26 |  |
| `template-tags` | ✅ works | 2 | 0 | 0 | 0 | 12-25 13:34 |  |
| `third-party-hosts` | ✅ works | 9 | 0 | 6 | 0 | 12-22 22:38 |  |
| `deploy-event` | ⚪ nothing to do | 0 | 0 | 0 | 0 | - |  |

## Does not go in the batch

Each has a pull request of its own, so one that fails holds back nothing else and one revert undoes it.

| Change | State | Who merges | Findings left | Merged | Closed | Open | Last merge | Look at |
|---|---|---|---|---|---|---|---|---|
| `curl-https-only` | 🟠 stopped | GEL | 39 | 21 | 0 | 0 | 12-24 01:35 |  |
| `directory-policy` | 🟠 stopped | GEL | 1146 | 9 | 0 | 0 | 12-24 01:11 |  |
| `docker-hardening` | 🟠 stopped | GEL | 526 | 33 | 1 | 0 | 12-22 21:04 |  |
| `frozen-install` | 🟠 stopped | GEL | 29 | 4 | 3 | 0 | 12-20 23:42 |  |
| `html-sanitization` | 🟠 stopped | GEL | 167 | 28 | 1 | 0 | 12-22 00:00 |  |
| `install-ignore-scripts` | 🟠 stopped | GEL | 1 | 39 | 1 | 0 | 12-22 06:49 |  |
| `package-metadata` | 🟠 stopped | GEL | 424 | 42 | 0 | 0 | 12-25 01:28 |  |
| `shell-install-scripts` | 🟠 stopped | GEL | 7 | 21 | 0 | 0 | 12-23 21:17 |  |
| `sonar-patterns` | 🟠 stopped | GEL | 110 | 29 | 0 | 0 | 12-24 16:24 |  |
| `wrangler-observability` | 🟠 stopped | GEL | 1 | 30 | 1 | 0 | 12-24 22:38 |  |
| `bench-move` | ✅ works | GEL | - | 29 | 0 | 0 | 12-21 10:26 |  |
| `code-alerts, drafts` | ✅ works | a person | - | 2 | 23 | 0 | 12-22 16:28 |  |
| `code-alerts, known kinds` | ✅ works | GEL | - | 13 | 2 | 0 | 12-24 16:01 |  |
| `crawl-trap` | ✅ works | a person | 0 | 1 | 0 | 0 | 12-25 20:37 |  |
| `dependabot-config` | ✅ works | GEL | 10 | 69 | 0 | 0 | 12-25 17:39 |  |
| `endowment` | ✅ works | GEL | - | 14 | 0 | 0 | 12-21 18:00 |  |
| `file-url-path` | ✅ works | GEL | 6 | 10 | 1 | 1 | 12-27 02:48 |  |
| `flisk-files` | ✅ works | GEL | - | 5 | 0 | 0 | 12-23 00:41 |  |
| `mcp-server` | ✅ works | GEL | 0 | 21 | 0 | 0 | 12-25 12:55 |  |
| `path-outside` | ✅ works | a person | 0 | 3 | 0 | 0 | 12-27 01:54 |  |
| `privacy-page` | ✅ works | GEL | 0 | 82 | 4 | 1 | 12-25 19:06 |  |
| `promote-mcp-server` | ✅ works | GEL | - | 2 | 0 | 0 | 12-27 01:17 |  |
| `redundant-npm-install` | ✅ works | GEL | 0 | 2 | 0 | 0 | 12-26 00:38 |  |
| `vite-client-types` | ✅ works | GEL | 0 | 3 | 0 | 0 | 12-22 11:13 |  |
| `workflow-checkout-safety` | ✅ works | GEL | 0 | 1 | 0 | 0 | 12-20 19:56 |  |
| `workflow-global-install` | ✅ works | GEL | 0 | 16 | 0 | 0 | 12-22 11:57 |  |
| `workflow-job-permissions` | ✅ works | GEL | 0 | 17 | 0 | 0 | 12-23 21:09 |  |
| `workflow-pipe-to-shell` | ✅ works | GEL | 0 | 7 | 0 | 0 | 12-22 01:50 |  |
| `workflow-timeouts` | ✅ works | GEL | 0 | 27 | 0 | 0 | 12-23 23:34 |  |
| `crawl-loop` | ⚪ nothing to do | GEL | 0 | 0 | 1 | 0 | - |  |
| `pinned-actions` | ⚪ nothing to do | GEL | 0 | 0 | 0 | 0 | - |  |
| `promote-guards` | ⚪ nothing to do | a person | - | 0 | 0 | 0 | - |  |
| `security-txt-expiry` | ⚪ nothing to do | a person | 0 | 0 | 0 | 0 | - |  |
| `shared-files` | ⚪ nothing to do | GEL | 0 | 0 | 0 | 0 | - |  |
| `stale-lockfile` | ⚪ nothing to do | GEL | 0 | 0 | 0 | 0 | - |  |

## Jobs that open pull requests

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `autofix` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52042087642) | 12-27 02:06 | 12-27 02:06 | runs the guard fixers, one pull request per fixer and repository |
| `batch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52045373731) | 12-27 02:36 | 12-27 02:36 | puts every pending org change of a repository in one pull request |
| `bench-move` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51956374557) | 12-26 13:45 | 12-26 13:45 | moves a root bench/ folder to docs/bench/ |
| `bench-refresh` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51602603596) | 12-24 14:15 | 12-24 14:15 | fallback of the batch: fresh MCP measurements |
| `ci-trim` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51961058627) | 12-26 14:26 | 12-26 14:26 | fallback of the batch: CI cuts |
| `code-alerts` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51951092056) | 12-26 12:58 | 12-26 12:58 | CodeQL alerts no fixer covers, with GitHub's autofix |
| `codeowners` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51955930812) | 12-26 13:41 | 12-26 13:41 | fallback of the batch: code owners |
| `dependabot-alerts` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52026218225) | 12-26 23:39 | 12-26 23:39 | fallback of the batch: Dependabot alerts |
| `deploy-event` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51959603526) | 12-26 14:14 | 12-26 14:14 | fallback of the batch: deploy again after a token change |
| `deploy-workflow` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51964802193) | 12-26 14:59 | 12-26 14:59 | fallback of the batch: the shared deploy |
| `ensure-endowment` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51961044419) | 12-26 14:26 | 12-26 14:26 | turns the endowment check on in the pilot repositories |
| `flisk-files` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51210184311) | 12-23 00:38 | 12-23 00:38 | writes the example repositories' Dockerfiles again |
| `promote` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/50806058131) | 12-21 13:00 | 12-21 13:00 | proposes which guard may block |
| `safe-deploy` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52036942806) | 12-27 01:17 | 12-27 01:17 | fallback of the batch: roll back a broken deploy |

## Jobs that work on open pull requests

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `board-agent` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/46327804715) | 11-30 00:15 | 11-30 00:15 | an agent works on an issue when someone presses assign |
| `directory-sync` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/50549735616) | 12-19 22:46 | 12-19 22:46 | turns the Claude directory's findings into issues and fixes |
| `merge-green` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52047058949) | 12-27 02:53 | 12-27 02:53 | merges agent, Dependabot and org pull requests that are green |
| `pr-conflicts` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52047086045) | 12-27 02:53 | 12-27 02:53 | resolves conflicts on our own branches |
| `contributor-merged` | [⚪ nothing to do](https://github.com/flisk-sh/gel/actions/runs/52047346226) | 12-27 02:56 | - | thanks a contributor after a merge |

## Jobs that watch and report

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `fix-report` | [🔴 failing](https://github.com/flisk-sh/gel/actions/runs/52047119017) | 12-27 02:54 | 12-27 02:25 | writes this page and the fixers' numbers |
| `heartbeat` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52045482750) | 12-27 02:38 | 12-27 02:38 | starts the merge job when GitHub's schedule is late |
| `ledger` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52047714063) | 12-27 03:00 | 12-27 03:00 | tells the ledger what runs, and carries out its repairs |
| `needs-you` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51939566911) | 12-26 11:13 | 12-26 11:13 | the morning list for the owner |
| `nightly-coverage` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52036930150) | 12-27 01:17 | 12-27 01:17 | starts the MCP autofix again where the night missed a repository |
| `north-star-measure` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/50809160842) | 12-21 13:17 | 12-21 13:17 | measures GEL's own goal |
| `open-issues` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52035298620) | 12-27 01:02 | 12-27 01:02 | lists issues an agent can take |
| `person-deletes-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52042870660) | 12-27 02:13 | 12-27 02:13 | alarm when many people's data is deleted |
| `quota-gate` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52047066327) | 12-27 02:53 | 12-27 02:53 | bot check on a site whose traffic jumps |
| `quota-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52045574149) | 12-27 02:38 | 12-27 02:38 | alarm before the Workers request limit |
| `red-defaults` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52043835067) | 12-27 02:22 | 12-27 02:22 | lists repositories whose main is red |
| `ruleset-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52047631920) | 12-27 02:59 | 12-27 02:59 | checks that main still requires its checks |
| `schedule-watchdog` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52047574789) | 12-27 02:58 | 12-27 02:58 | starts scheduled jobs GitHub skipped, and watches the merge job |
| `site-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52036946104) | 12-27 01:17 | 12-27 01:17 | opens every live site in a browser and checks its sitemap |
| `sonar-parity` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/50807193189) | 12-21 13:06 | 12-21 13:06 | SonarCloud rules GEL misses |
| `startup-failures` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51959349616) | 12-26 14:12 | 12-26 14:12 | alarm for workflows GitHub refused to start |
| `trace-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52035318516) | 12-27 01:02 | 12-27 01:02 | turns error groups from Traces into reverts and fix-list entries |
| `pr-causes` | ⚪ not run yet | - | - | why pull requests got stuck, each week |

## GEL's own repository

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `auto-release` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52046959567) | 12-27 02:52 | 12-27 02:52 | releases GEL |
| `ci` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52047086050) | 12-27 02:53 | 12-27 02:53 | tests GEL |
| `dogfood` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52047086227) | 12-27 02:53 | 12-27 02:53 | runs the guards on GEL |
| `flisk-ci` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52047086255) | 12-27 02:53 | 12-27 02:53 | dependency review and CodeQL for GEL |
| `ledger-deploy` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52045361599) | 12-27 02:36 | 12-27 02:36 | deploys the ledger |
| `meta-eval` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51932405566) | 12-26 10:07 | 12-26 10:07 | checks each night that the guards are still right |
| `move-v1` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52047022580) | 12-27 02:53 | 12-27 02:53 | moves the v1 tag after a release |
| `site-deploy` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51987902775) | 12-26 18:12 | 12-26 18:12 | deploys gel.flisk.si |

## The states

- **failing**: the job's last finished run failed. **late**: its schedule passed and it did not run. **never ran**: older than 8 days and no run, or the workflow is missing.
- **stuck**: a pull request is open for 24 hours or more, or has a conflict. **waits for you**: by design a person merges it.
- **delivers nothing**: the guard has findings, and the fixer opened no pull request.
- **waits for the batch**: the guard has findings, and this fixer has no pull request of its own. The next `pin` change brings the fix to each repository.
- **stopped**: the fixer merged what it could. Findings are left and nothing merged for 48 hours: the rest needs a person or a better rule.
- **works**: something merged. **started**: opened, not merged yet. **nothing to do**: no findings and no pull request.

What goes in the batch and why: [ADR 0039](https://github.com/flisk-sh/gel/blob/main/docs/adr/0039-what-goes-in-the-batch-and-one-page-that-shows-every-job.md). What each fixer found over 30 days: [fix-report.md](fix-report.md).
