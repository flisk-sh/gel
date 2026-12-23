# What GEL is doing

Written 2026-12-23 22:35 UTC from GitHub, by `scripts/status.mjs`. Pull requests are the open ones, and those opened in the last 7 days.

**4 things need a fix, 1 waits for you, 2 stopped with 404 findings left, 76 fine.** Problems are at the top of each table.

## Goes in the batch

One pull request per repository (`gel/batch`) carries all of these. 439 opened, 360 of them with one change only.

| Change | State | Merged in a batch | Merged alone | Closed | Open | Last merge | Look at |
|---|---|---|---|---|---|---|---|
| `bench-refresh` | ✅ works | 0 | 36 | 0 | 0 | 12-21 16:05 |  |
| `ci-trim` | ✅ works | 6 | 93 | 2 | 1 | 12-23 12:23 |  |
| `codeowners` | ✅ works | 0 | 8 | 0 | 0 | 12-20 19:01 |  |
| `dependabot-alerts` | ✅ works | 0 | 16 | 1 | 0 | 12-23 00:36 |  |
| `deploy-event` | ✅ works | 0 | 15 | 0 | 0 | 12-19 23:57 |  |
| `deploy-workflow` | ✅ works | 0 | 14 | 1 | 0 | 12-21 17:13 |  |
| `icons` | ✅ works | 9 | 0 | 0 | 0 | 12-22 13:38 |  |
| `mcp-probe` | ✅ works | 0 | 14 | 0 | 0 | 12-20 23:55 |  |
| `pin` | ✅ works | 346 | 1097 | 55 | 13 | 12-23 22:31 |  |
| `safe-deploy` | ✅ works | 3 | 52 | 4 | 1 | 12-23 22:01 |  |
| `shared-pages` | ✅ works | 29 | 0 | 0 | 0 | 12-23 15:36 |  |
| `site-chrome` | ✅ works | 35 | 0 | 0 | 2 | 12-23 22:24 |  |
| `third-party-hosts` | ✅ works | 9 | 0 | 6 | 0 | 12-22 22:38 |  |

## Does not go in the batch

Each has a pull request of its own, so one that fails holds back nothing else and one revert undoes it.

| Change | State | Who merges | Findings left | Merged | Closed | Open | Last merge | Look at |
|---|---|---|---|---|---|---|---|---|
| `directory-policy` | 🔴 stuck | GEL | 1415 | 9 | 0 | 1 | 12-20 20:15 | [sdd#31](https://redirect.github.com/flisk-sh/sdd/pull/31) |
| `pinned-actions` | 🔴 delivers nothing | GEL | 1 | 0 | 0 | 0 | - |  |
| `wrangler-observability` | 🟡 waits for you | a person | 31 | 4 | 0 | 6 | 12-23 18:44 | [login#93](https://redirect.github.com/flisk-sh/login/pull/93), [founder#203](https://redirect.github.com/flisk-sh/founder/pull/203), [bot#88](https://redirect.github.com/flisk-sh/bot/pull/88), [website#380](https://redirect.github.com/flisk-sh/website/pull/380), [maps#91](https://redirect.github.com/flisk-sh/maps/pull/91), [run-my-agents#528](https://redirect.github.com/flisk-sh/run-my-agents/pull/528) |
| `frozen-install` | 🟠 stopped | GEL | 165 | 4 | 3 | 0 | 12-20 23:42 |  |
| `sonar-patterns` | 🟠 stopped | GEL | 239 | 5 | 0 | 0 | 12-19 20:19 |  |
| `bench-move` | ✅ works | GEL | - | 29 | 0 | 0 | 12-21 10:26 |  |
| `code-alerts, drafts` | ✅ works | a person | - | 2 | 21 | 0 | 12-22 16:28 |  |
| `code-alerts, known kinds` | ✅ works | GEL | - | 12 | 2 | 0 | 12-22 15:04 |  |
| `crawl-trap` | ✅ works | a person | 0 | 1 | 0 | 0 | 12-21 12:01 |  |
| `curl-https-only` | ✅ works | GEL | 44 | 19 | 0 | 0 | 12-22 01:37 |  |
| `dependabot-config` | ✅ works | GEL | 62 | 26 | 0 | 2 | 12-23 22:08 |  |
| `docker-hardening` | ✅ works | GEL | 527 | 33 | 1 | 0 | 12-22 21:04 |  |
| `endowment` | ✅ works | GEL | - | 14 | 0 | 0 | 12-21 18:00 |  |
| `flisk-files` | ✅ works | GEL | - | 5 | 0 | 0 | 12-23 00:41 |  |
| `html-sanitization` | ✅ works | GEL | 159 | 28 | 1 | 0 | 12-22 00:00 |  |
| `install-ignore-scripts` | ✅ works | GEL | 1 | 39 | 1 | 0 | 12-22 06:49 |  |
| `mcp-server` | ✅ works | GEL | 0 | 22 | 0 | 0 | 12-21 21:48 |  |
| `package-metadata` | ✅ works | GEL | 765 | 3 | 0 | 6 | 12-23 22:35 |  |
| `privacy-page` | ✅ works | GEL | 0 | 71 | 2 | 0 | 12-23 21:53 |  |
| `shell-install-scripts` | ✅ works | GEL | 6 | 21 | 0 | 0 | 12-23 21:17 |  |
| `vite-client-types` | ✅ works | GEL | 0 | 3 | 0 | 0 | 12-22 11:13 |  |
| `workflow-checkout-safety` | ✅ works | GEL | 0 | 1 | 0 | 0 | 12-20 19:56 |  |
| `workflow-global-install` | ✅ works | GEL | 0 | 16 | 0 | 0 | 12-22 11:57 |  |
| `workflow-job-permissions` | ✅ works | GEL | 0 | 17 | 0 | 0 | 12-23 21:09 |  |
| `workflow-pipe-to-shell` | ✅ works | GEL | 0 | 7 | 0 | 0 | 12-22 01:50 |  |
| `workflow-timeouts` | ✅ works | GEL | 21 | 14 | 0 | 3 | 12-23 16:18 |  |
| `promote-guards` | ⚪ nothing to do | a person | - | 0 | 0 | 0 | - |  |
| `promote-mcp-server` | ⚪ nothing to do | GEL | - | 0 | 0 | 0 | - |  |
| `shared-files` | ⚪ nothing to do | GEL | 0 | 0 | 0 | 0 | - |  |

## Jobs that open pull requests

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `safe-deploy` | [🔴 failing](https://github.com/flisk-sh/gel/actions/runs/51417432658) | 12-23 19:20 | 12-23 14:24 | fallback of the batch: roll back a broken deploy |
| `autofix` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51438249527) | 12-23 21:07 | 12-23 21:07 | runs the guard fixers, one pull request per fixer and repository |
| `batch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51447155494) | 12-23 21:54 | 12-23 21:54 | puts every pending org change of a repository in one pull request |
| `bench-move` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51355400725) | 12-23 14:24 | 12-23 14:24 | moves a root bench/ folder to docs/bench/ |
| `bench-refresh` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/50840359302) | 12-21 15:59 | 12-21 15:59 | fallback of the batch: fresh MCP measurements |
| `ci-trim` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51365497687) | 12-23 15:12 | 12-23 15:12 | fallback of the batch: CI cuts |
| `code-alerts` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51347352443) | 12-23 13:45 | 12-23 13:45 | CodeQL alerts no fixer covers, with GitHub's autofix |
| `codeowners` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51354284251) | 12-23 14:19 | 12-23 14:19 | fallback of the batch: code owners |
| `dependabot-alerts` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51435314478) | 12-23 20:51 | 12-23 20:51 | fallback of the batch: Dependabot alerts |
| `deploy-event` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51362096259) | 12-23 14:56 | 12-23 14:56 | fallback of the batch: deploy again after a token change |
| `deploy-workflow` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51374211629) | 12-23 15:52 | 12-23 15:52 | fallback of the batch: the shared deploy |
| `ensure-endowment` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51365472723) | 12-23 15:12 | 12-23 15:12 | turns the endowment check on in the pilot repositories |
| `flisk-files` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51210184311) | 12-23 00:38 | 12-23 00:38 | writes the example repositories' Dockerfiles again |
| `promote` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/50806058131) | 12-21 13:00 | 12-21 13:00 | proposes which guard may block |

## Jobs that work on open pull requests

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `board-agent` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/46327804715) | 11-30 00:15 | 11-30 00:15 | an agent works on an issue when someone presses assign |
| `directory-sync` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/50549735616) | 12-19 22:46 | 12-19 22:46 | turns the Claude directory's findings into issues and fixes |
| `merge-green` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51452297031) | 12-23 22:22 | 12-23 22:22 | merges agent, Dependabot and org pull requests that are green |
| `pr-conflicts` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51453385604) | 12-23 22:28 | 12-23 22:28 | resolves conflicts on our own branches |
| `contributor-merged` | [⚪ nothing to do](https://github.com/flisk-sh/gel/actions/runs/51453386071) | 12-23 22:28 | - | thanks a contributor after a merge |

## Jobs that watch and report

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `fix-report` | [🔴 failing](https://github.com/flisk-sh/gel/actions/runs/51451233501) | 12-23 22:16 | 12-23 13:17 | writes this page and the fixers' numbers |
| `heartbeat` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51449736312) | 12-23 22:08 | 12-23 22:08 | starts the merge job when GitHub's schedule is late |
| `needs-you` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51454017265) | 12-23 22:32 | 12-23 22:32 | the morning list for the owner |
| `nightly-coverage` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51449729404) | 12-23 22:08 | 12-23 22:08 | starts the MCP autofix again where the night missed a repository |
| `north-star-measure` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/50809160842) | 12-21 13:17 | 12-21 13:17 | measures GEL's own goal |
| `open-issues` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51446381851) | 12-23 21:50 | 12-23 21:50 | lists issues an agent can take |
| `person-deletes-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51421955352) | 12-23 19:42 | 12-23 19:42 | alarm when many people's data is deleted |
| `quota-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51444069927) | 12-23 21:37 | 12-23 21:37 | alarm before the Workers request limit |
| `red-defaults` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51452168404) | 12-23 22:21 | 12-23 22:21 | lists repositories whose main is red |
| `ruleset-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51454501416) | 12-23 22:34 | 12-23 22:34 | checks that main still requires its checks |
| `schedule-watchdog` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51454421487) | 12-23 22:34 | 12-23 22:34 | starts scheduled jobs GitHub skipped |
| `site-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51417440526) | 12-23 19:20 | 12-23 19:20 | opens every live site in a browser |
| `sonar-parity` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/50807193189) | 12-21 13:06 | 12-21 13:06 | SonarCloud rules GEL misses |
| `startup-failures` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51361707625) | 12-23 14:54 | 12-23 14:54 | alarm for workflows GitHub refused to start |
| `pr-causes` | ⚪ not run yet | - | - | why pull requests got stuck, each week |

## GEL's own repository

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `auto-release` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51450797678) | 12-23 22:14 | 12-23 22:14 | releases GEL |
| `ci` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51453385609) | 12-23 22:28 | 12-23 22:28 | tests GEL |
| `dogfood` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51453385945) | 12-23 22:28 | 12-23 22:28 | runs the guards on GEL |
| `flisk-ci` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51453386607) | 12-23 22:28 | 12-23 22:28 | dependency review and CodeQL for GEL |
| `meta-eval` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51306271625) | 12-23 10:11 | 12-23 10:11 | checks each night that the guards are still right |
| `move-v1` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51450860535) | 12-23 22:14 | 12-23 22:14 | moves the v1 tag after a release |
| `site-deploy` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51374034943) | 12-23 15:51 | 12-23 15:51 | deploys gel.flisk.si |

## The states

- **failing**: the job's last finished run failed. **late**: its schedule passed and it did not run. **never ran**: older than 8 days and no run.
- **stuck**: a pull request is open for 24 hours or more, or has a conflict. **waits for you**: by design a person merges it.
- **delivers nothing**: the guard has findings, and the fixer opened no pull request.
- **stopped**: the fixer merged what it could. Findings are left and nothing merged for 48 hours: the rest needs a person or a better rule.
- **works**: something merged. **started**: opened, not merged yet. **nothing to do**: no findings and no pull request.

What goes in the batch and why: [ADR 0036](https://github.com/flisk-sh/gel/blob/main/docs/adr/0036-what-goes-in-the-batch-and-one-page-that-shows-every-job.md). What each fixer found over 30 days: [fix-report.md](fix-report.md).
