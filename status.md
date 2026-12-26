# What GEL is doing

Written 2026-12-26 23:09 UTC from GitHub, by `scripts/status.mjs`. Pull requests are the open ones, and those opened in the last 7 days.

**2 things need a fix, 1 waits for you, 9 stopped with 2004 findings left, 88 fine.** Problems are at the top of each table.

## Goes in the batch

One pull request per repository (`gel/batch`) carries all of these. 914 opened, 724 of them with one change only.

| Change | State | Merged in a batch | Merged alone | Closed | Open | Last merge | Look at |
|---|---|---|---|---|---|---|---|
| `bench-refresh` | ✅ works | 8 | 63 | 0 | 0 | 12-24 19:23 |  |
| `ci-trim` | ✅ works | 6 | 94 | 2 | 0 | 12-24 01:04 |  |
| `codeowners` | ✅ works | 1 | 11 | 0 | 0 | 12-26 12:52 |  |
| `dependabot-alerts` | ✅ works | 0 | 16 | 1 | 0 | 12-23 00:36 |  |
| `deploy-event` | ✅ works | 0 | 15 | 0 | 0 | 12-19 23:57 |  |
| `deploy-workflow` | ✅ works | 0 | 14 | 1 | 0 | 12-21 17:13 |  |
| `every-site` | ✅ works | 3 | 0 | 0 | 0 | 12-26 22:41 |  |
| `icons` | ✅ works | 36 | 0 | 0 | 0 | 12-26 22:44 |  |
| `install-deps` | ✅ works | 18 | 0 | 0 | 0 | 12-26 13:58 |  |
| `mcp-probe` | ✅ works | 0 | 14 | 0 | 0 | 12-20 23:55 |  |
| `pin` | ✅ works | 708 | 846 | 58 | 0 | 12-26 22:59 |  |
| `principles` | ✅ works | 143 | 0 | 0 | 0 | 12-26 17:26 |  |
| `safe-deploy` | ✅ works | 5 | 53 | 4 | 0 | 12-24 19:42 |  |
| `service-jwt` | ✅ works | 11 | 0 | 0 | 0 | 12-24 20:36 |  |
| `shared-pages` | ✅ works | 30 | 0 | 0 | 0 | 12-25 07:30 |  |
| `site-chrome` | ✅ works | 37 | 0 | 0 | 0 | 12-24 00:23 |  |
| `sitemap` | ✅ works | 13 | 0 | 0 | 0 | 12-26 12:36 |  |
| `sync-retry` | ✅ works | 10 | 0 | 0 | 0 | 12-26 17:26 |  |
| `template-tags` | ✅ works | 2 | 0 | 0 | 0 | 12-25 13:34 |  |
| `third-party-hosts` | ✅ works | 9 | 0 | 6 | 0 | 12-22 22:38 |  |

## Does not go in the batch

Each has a pull request of its own, so one that fails holds back nothing else and one revert undoes it.

| Change | State | Who merges | Findings left | Merged | Closed | Open | Last merge | Look at |
|---|---|---|---|---|---|---|---|---|
| `path-outside` | 🟡 waits for you | a person | 2 | 2 | 0 | 1 | 12-26 17:31 | [pages#427](https://redirect.github.com/flisk-sh/pages/pull/427) |
| `curl-https-only` | 🟠 stopped | GEL | 39 | 21 | 0 | 0 | 12-24 01:35 |  |
| `directory-policy` | 🟠 stopped | GEL | 1146 | 10 | 0 | 0 | 12-24 01:11 |  |
| `docker-hardening` | 🟠 stopped | GEL | 526 | 33 | 1 | 0 | 12-22 21:04 |  |
| `frozen-install` | 🟠 stopped | GEL | 38 | 4 | 3 | 0 | 12-20 23:42 |  |
| `html-sanitization` | 🟠 stopped | GEL | 145 | 28 | 1 | 0 | 12-22 00:00 |  |
| `install-ignore-scripts` | 🟠 stopped | GEL | 1 | 39 | 1 | 0 | 12-22 06:49 |  |
| `shell-install-scripts` | 🟠 stopped | GEL | 7 | 21 | 0 | 0 | 12-23 21:17 |  |
| `sonar-patterns` | 🟠 stopped | GEL | 101 | 31 | 0 | 0 | 12-24 16:24 |  |
| `wrangler-observability` | 🟠 stopped | GEL | 1 | 30 | 1 | 0 | 12-24 22:38 |  |
| `bench-move` | ✅ works | GEL | - | 29 | 0 | 0 | 12-21 10:26 |  |
| `code-alerts, drafts` | ✅ works | a person | - | 2 | 23 | 0 | 12-22 16:28 |  |
| `code-alerts, known kinds` | ✅ works | GEL | - | 13 | 2 | 0 | 12-24 16:01 |  |
| `crawl-trap` | ✅ works | a person | 0 | 1 | 0 | 0 | 12-25 20:37 |  |
| `dependabot-config` | ✅ works | GEL | 10 | 69 | 0 | 0 | 12-25 17:39 |  |
| `endowment` | ✅ works | GEL | - | 14 | 0 | 0 | 12-21 18:00 |  |
| `file-url-path` | ✅ works | GEL | 3 | 8 | 1 | 1 | 12-26 20:45 |  |
| `flisk-files` | ✅ works | GEL | - | 5 | 0 | 0 | 12-23 00:41 |  |
| `mcp-server` | ✅ works | GEL | 0 | 22 | 0 | 0 | 12-25 12:55 |  |
| `package-metadata` | ✅ works | GEL | 424 | 42 | 0 | 0 | 12-25 01:28 |  |
| `privacy-page` | ✅ works | GEL | 1 | 82 | 4 | 0 | 12-25 19:06 |  |
| `promote-mcp-server` | ✅ works | GEL | - | 1 | 0 | 0 | 12-25 23:18 |  |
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
| `autofix` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52014558339) | 12-26 21:57 | 12-26 21:57 | runs the guard fixers, one pull request per fixer and repository |
| `batch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52016571933) | 12-26 22:14 | 12-26 22:14 | puts every pending org change of a repository in one pull request |
| `bench-move` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51956374557) | 12-26 13:45 | 12-26 13:45 | moves a root bench/ folder to docs/bench/ |
| `bench-refresh` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51602603596) | 12-24 14:15 | 12-24 14:15 | fallback of the batch: fresh MCP measurements |
| `ci-trim` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51961058627) | 12-26 14:26 | 12-26 14:26 | fallback of the batch: CI cuts |
| `code-alerts` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51951092056) | 12-26 12:58 | 12-26 12:58 | CodeQL alerts no fixer covers, with GitHub's autofix |
| `codeowners` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51955930812) | 12-26 13:41 | 12-26 13:41 | fallback of the batch: code owners |
| `dependabot-alerts` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52007444551) | 12-26 20:55 | 12-26 20:55 | fallback of the batch: Dependabot alerts |
| `deploy-event` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51959603526) | 12-26 14:14 | 12-26 14:14 | fallback of the batch: deploy again after a token change |
| `deploy-workflow` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51964802193) | 12-26 14:59 | 12-26 14:59 | fallback of the batch: the shared deploy |
| `ensure-endowment` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51961044419) | 12-26 14:26 | 12-26 14:26 | turns the endowment check on in the pilot repositories |
| `flisk-files` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51210184311) | 12-23 00:38 | 12-23 00:38 | writes the example repositories' Dockerfiles again |
| `promote` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/50806058131) | 12-21 13:00 | 12-21 13:00 | proposes which guard may block |
| `safe-deploy` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52018076676) | 12-26 22:27 | 12-26 22:27 | fallback of the batch: roll back a broken deploy |

## Jobs that work on open pull requests

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `board-agent` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/46327804715) | 11-30 00:15 | 11-30 00:15 | an agent works on an issue when someone presses assign |
| `directory-sync` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/50549735616) | 12-19 22:46 | 12-19 22:46 | turns the Claude directory's findings into issues and fixes |
| `merge-green` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52021558719) | 12-26 22:58 | 12-26 22:58 | merges agent, Dependabot and org pull requests that are green |
| `pr-conflicts` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52019915106) | 12-26 22:43 | 12-26 22:43 | resolves conflicts on our own branches |
| `contributor-merged` | [⚪ nothing to do](https://github.com/flisk-sh/gel/actions/runs/51993566905) | 12-26 18:58 | - | thanks a contributor after a merge |

## Jobs that watch and report

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `ledger` | [🔴 failing](https://github.com/flisk-sh/gel/actions/runs/52021564373) 39 times in a row | 12-26 22:58 | - | tells the ledger what runs, and carries out its repairs |
| `fix-report` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52003902265) | 12-26 20:25 | 12-26 20:25 | writes this page and the fixers' numbers |
| `heartbeat` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52019868535) | 12-26 22:43 | 12-26 22:43 | starts the merge job when GitHub's schedule is late |
| `needs-you` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51939566911) | 12-26 11:13 | 12-26 11:13 | the morning list for the owner |
| `nightly-coverage` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52017007779) | 12-26 22:18 | 12-26 22:18 | starts the MCP autofix again where the night missed a repository |
| `north-star-measure` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/50809160842) | 12-21 13:17 | 12-21 13:17 | measures GEL's own goal |
| `open-issues` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52014606239) | 12-26 21:57 | 12-26 21:57 | lists issues an agent can take |
| `person-deletes-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52019910352) | 12-26 22:43 | 12-26 22:43 | alarm when many people's data is deleted |
| `quota-gate` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52021567032) | 12-26 22:58 | 12-26 22:58 | bot check on a site whose traffic jumps |
| `quota-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52019921201) | 12-26 22:43 | 12-26 22:43 | alarm before the Workers request limit |
| `red-defaults` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52018182844) | 12-26 22:28 | 12-26 22:28 | lists repositories whose main is red |
| `ruleset-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52021612365) | 12-26 22:59 | 12-26 22:59 | checks that main still requires its checks |
| `schedule-watchdog` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52021561496) | 12-26 22:58 | 12-26 22:58 | starts scheduled jobs GitHub skipped, and watches the merge job |
| `site-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52017305293) | 12-26 22:20 | 12-26 22:20 | opens every live site in a browser and checks its sitemap |
| `sonar-parity` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/50807193189) | 12-21 13:06 | 12-21 13:06 | SonarCloud rules GEL misses |
| `startup-failures` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51959349616) | 12-26 14:12 | 12-26 14:12 | alarm for workflows GitHub refused to start |
| `trace-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52013887982) | 12-26 21:51 | 12-26 21:51 | turns error groups from Traces into reverts and fix-list entries |
| `pr-causes` | ⚪ not run yet | - | - | why pull requests got stuck, each week |

## GEL's own repository

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `ledger-deploy` | [🔴 failing](https://github.com/flisk-sh/gel/actions/runs/51993566368) | 12-26 18:58 | 12-26 18:22 | deploys the ledger |
| `auto-release` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52008600994) | 12-26 21:05 | 12-26 21:05 | releases GEL |
| `ci` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51993566125) | 12-26 18:58 | 12-26 18:58 | tests GEL |
| `dogfood` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51993566264) | 12-26 18:58 | 12-26 18:58 | runs the guards on GEL |
| `flisk-ci` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51993566553) | 12-26 18:58 | 12-26 18:58 | dependency review and CodeQL for GEL |
| `meta-eval` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51932405566) | 12-26 10:07 | 12-26 10:07 | checks each night that the guards are still right |
| `move-v1` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/52008649543) | 12-26 21:06 | 12-26 21:06 | moves the v1 tag after a release |
| `site-deploy` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51987902775) | 12-26 18:12 | 12-26 18:12 | deploys gel.flisk.si |

## The states

- **failing**: the job's last finished run failed. **late**: its schedule passed and it did not run. **never ran**: older than 8 days and no run, or the workflow is missing.
- **stuck**: a pull request is open for 24 hours or more, or has a conflict. **waits for you**: by design a person merges it.
- **delivers nothing**: the guard has findings, and the fixer opened no pull request.
- **waits for the batch**: the guard has findings, and this fixer has no pull request of its own. The next `pin` change brings the fix to each repository.
- **stopped**: the fixer merged what it could. Findings are left and nothing merged for 48 hours: the rest needs a person or a better rule.
- **works**: something merged. **started**: opened, not merged yet. **nothing to do**: no findings and no pull request.

What goes in the batch and why: [ADR 0039](https://github.com/flisk-sh/gel/blob/main/docs/adr/0039-what-goes-in-the-batch-and-one-page-that-shows-every-job.md). What each fixer found over 30 days: [fix-report.md](fix-report.md).
