# What GEL is doing

Written 2026-12-24 23:49 UTC from GitHub, by `scripts/status.mjs`. Pull requests are the open ones, and those opened in the last 7 days.

**0 things need a fix, 0 wait for you, 4 stopped with 836 findings left, 84 fine.** Problems are at the top of each table.

## Goes in the batch

One pull request per repository (`gel/batch`) carries all of these. 607 opened, 500 of them with one change only.

| Change | State | Merged in a batch | Merged alone | Closed | Open | Last merge | Look at |
|---|---|---|---|---|---|---|---|
| `bench-refresh` | ✅ works | 8 | 63 | 0 | 0 | 12-24 19:23 |  |
| `ci-trim` | ✅ works | 6 | 94 | 2 | 0 | 12-24 01:04 |  |
| `codeowners` | ✅ works | 0 | 8 | 0 | 0 | 12-20 19:01 |  |
| `dependabot-alerts` | ✅ works | 0 | 16 | 1 | 0 | 12-23 00:36 |  |
| `deploy-event` | ✅ works | 0 | 15 | 0 | 0 | 12-19 23:57 |  |
| `deploy-workflow` | ✅ works | 0 | 14 | 1 | 0 | 12-21 17:13 |  |
| `icons` | ✅ works | 28 | 0 | 0 | 0 | 12-24 19:49 |  |
| `mcp-probe` | ✅ works | 0 | 14 | 0 | 0 | 12-20 23:55 |  |
| `pin` | ✅ works | 492 | 1005 | 58 | 0 | 12-24 22:17 |  |
| `principles` | ✅ works | 20 | 0 | 0 | 0 | 12-24 19:49 |  |
| `safe-deploy` | ✅ works | 5 | 53 | 4 | 0 | 12-24 19:42 |  |
| `service-jwt` | ✅ works | 11 | 0 | 0 | 0 | 12-24 20:36 |  |
| `shared-pages` | ✅ works | 29 | 0 | 0 | 0 | 12-23 15:36 |  |
| `site-chrome` | ✅ works | 37 | 0 | 0 | 0 | 12-24 00:23 |  |
| `third-party-hosts` | ✅ works | 9 | 0 | 6 | 0 | 12-22 22:38 |  |

## Does not go in the batch

Each has a pull request of its own, so one that fails holds back nothing else and one revert undoes it.

| Change | State | Who merges | Findings left | Merged | Closed | Open | Last merge | Look at |
|---|---|---|---|---|---|---|---|---|
| `docker-hardening` | 🟠 stopped | GEL | 520 | 33 | 1 | 0 | 12-22 21:04 |  |
| `frozen-install` | 🟠 stopped | GEL | 158 | 4 | 3 | 0 | 12-20 23:42 |  |
| `html-sanitization` | 🟠 stopped | GEL | 157 | 28 | 1 | 0 | 12-22 00:00 |  |
| `install-ignore-scripts` | 🟠 stopped | GEL | 1 | 39 | 1 | 0 | 12-22 06:49 |  |
| `bench-move` | ✅ works | GEL | - | 29 | 0 | 0 | 12-21 10:26 |  |
| `code-alerts, drafts` | ✅ works | a person | - | 2 | 21 | 0 | 12-22 16:28 |  |
| `code-alerts, known kinds` | ✅ works | GEL | - | 13 | 2 | 0 | 12-24 16:01 |  |
| `curl-https-only` | ✅ works | GEL | 35 | 21 | 0 | 0 | 12-24 01:35 |  |
| `dependabot-config` | ✅ works | GEL | 16 | 67 | 0 | 0 | 12-24 01:44 |  |
| `directory-policy` | ✅ works | GEL | 937 | 10 | 0 | 0 | 12-24 01:11 |  |
| `endowment` | ✅ works | GEL | - | 14 | 0 | 0 | 12-21 18:00 |  |
| `flisk-files` | ✅ works | GEL | - | 5 | 0 | 0 | 12-23 00:41 |  |
| `mcp-server` | ✅ works | GEL | 0 | 22 | 0 | 0 | 12-21 21:48 |  |
| `package-metadata` | ✅ works | GEL | 417 | 41 | 0 | 0 | 12-24 01:47 |  |
| `privacy-page` | ✅ works | GEL | 0 | 74 | 2 | 0 | 12-24 22:35 |  |
| `redundant-npm-install` | ✅ works | GEL | 0 | 1 | 0 | 0 | 12-24 15:30 |  |
| `shared-files` | 🟢 waits for the batch | GEL | 1 | 0 | 0 | 0 | - |  |
| `shell-install-scripts` | ✅ works | GEL | 0 | 21 | 0 | 0 | 12-23 21:17 |  |
| `sonar-patterns` | ✅ works | GEL | 110 | 34 | 0 | 0 | 12-24 16:24 |  |
| `vite-client-types` | ✅ works | GEL | 0 | 3 | 0 | 0 | 12-22 11:13 |  |
| `workflow-checkout-safety` | ✅ works | GEL | 0 | 1 | 0 | 0 | 12-20 19:56 |  |
| `workflow-global-install` | ✅ works | GEL | 0 | 16 | 0 | 0 | 12-22 11:57 |  |
| `workflow-job-permissions` | ✅ works | GEL | 0 | 17 | 0 | 0 | 12-23 21:09 |  |
| `workflow-pipe-to-shell` | ✅ works | GEL | 0 | 7 | 0 | 0 | 12-22 01:50 |  |
| `workflow-timeouts` | ✅ works | GEL | 0 | 27 | 0 | 0 | 12-23 23:34 |  |
| `wrangler-observability` | ✅ works | GEL | 1 | 30 | 1 | 0 | 12-24 22:38 |  |
| `crawl-loop` | ⚪ nothing to do | GEL | 0 | 0 | 0 | 0 | - |  |
| `crawl-trap` | ⚪ nothing to do | a person | 0 | 0 | 0 | 0 | - |  |
| `pinned-actions` | ⚪ nothing to do | GEL | 0 | 0 | 0 | 0 | - |  |
| `promote-guards` | ⚪ nothing to do | a person | - | 0 | 0 | 0 | - |  |
| `promote-mcp-server` | ⚪ nothing to do | GEL | - | 0 | 0 | 0 | - |  |

## Jobs that open pull requests

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `autofix` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51687566449) | 12-24 23:37 | 12-24 23:37 | runs the guard fixers, one pull request per fixer and repository |
| `batch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51676652759) | 12-24 22:15 | 12-24 22:15 | puts every pending org change of a repository in one pull request |
| `bench-move` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51604214018) | 12-24 14:25 | 12-24 14:25 | moves a root bench/ folder to docs/bench/ |
| `bench-refresh` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51602603596) | 12-24 14:15 | 12-24 14:15 | fallback of the batch: fresh MCP measurements |
| `ci-trim` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51611214538) | 12-24 15:06 | 12-24 15:06 | fallback of the batch: CI cuts |
| `code-alerts` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51598354344) | 12-24 13:50 | 12-24 13:50 | CodeQL alerts no fixer covers, with GitHub's autofix |
| `codeowners` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51603433152) | 12-24 14:20 | 12-24 14:20 | fallback of the batch: code owners |
| `dependabot-alerts` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51664397412) | 12-24 20:47 | 12-24 20:47 | fallback of the batch: Dependabot alerts |
| `deploy-event` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51608950519) | 12-24 14:53 | 12-24 14:53 | fallback of the batch: deploy again after a token change |
| `deploy-workflow` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51617952137) | 12-24 15:46 | 12-24 15:46 | fallback of the batch: the shared deploy |
| `ensure-endowment` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51611201121) | 12-24 15:06 | 12-24 15:06 | turns the endowment check on in the pilot repositories |
| `flisk-files` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51210184311) | 12-23 00:38 | 12-23 00:38 | writes the example repositories' Dockerfiles again |
| `promote` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/50806058131) | 12-21 13:00 | 12-21 13:00 | proposes which guard may block |
| `safe-deploy` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51684776199) | 12-24 23:16 | 12-24 23:16 | fallback of the batch: roll back a broken deploy |

## Jobs that work on open pull requests

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `board-agent` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/46327804715) | 11-30 00:15 | 11-30 00:15 | an agent works on an issue when someone presses assign |
| `directory-sync` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/50549735616) | 12-19 22:46 | 12-19 22:46 | turns the Claude directory's findings into issues and fixes |
| `merge-green` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51684802009) | 12-24 23:16 | 12-24 23:16 | merges agent, Dependabot and org pull requests that are green |
| `pr-conflicts` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51687506770) | 12-24 23:36 | 12-24 23:36 | resolves conflicts on our own branches |
| `contributor-merged` | [⚪ nothing to do](https://github.com/flisk-sh/gel/actions/runs/51689141671) | 12-24 23:49 | - | thanks a contributor after a merge |

## Jobs that watch and report

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `fix-report` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51657002606) | 12-24 19:56 | 12-24 19:56 | writes this page and the fixers' numbers |
| `heartbeat` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51686923658) | 12-24 23:32 | 12-24 23:32 | starts the merge job when GitHub's schedule is late |
| `needs-you` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51579193466) | 12-24 11:51 | 12-24 11:51 | the morning list for the owner |
| `nightly-coverage` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51681899163) | 12-24 22:54 | 12-24 22:54 | starts the MCP autofix again where the night missed a repository |
| `north-star-measure` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/50809160842) | 12-21 13:17 | 12-21 13:17 | measures GEL's own goal |
| `open-issues` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51673528125) | 12-24 21:53 | 12-24 21:53 | lists issues an agent can take |
| `person-deletes-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51657229261) | 12-24 19:58 | 12-24 19:58 | alarm when many people's data is deleted |
| `quota-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51687560702) | 12-24 23:37 | 12-24 23:37 | alarm before the Workers request limit |
| `red-defaults` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51685457118) | 12-24 23:21 | 12-24 23:21 | lists repositories whose main is red |
| `ruleset-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51687728018) | 12-24 23:38 | 12-24 23:38 | checks that main still requires its checks |
| `schedule-watchdog` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51688885074) | 12-24 23:47 | 12-24 23:47 | starts scheduled jobs GitHub skipped |
| `site-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51650225514) | 12-24 19:10 | 12-24 19:10 | opens every live site in a browser |
| `sonar-parity` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/50807193189) | 12-21 13:06 | 12-21 13:06 | SonarCloud rules GEL misses |
| `startup-failures` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51684378272) | 12-24 23:13 | 12-24 23:13 | alarm for workflows GitHub refused to start |
| `trace-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51682255285) | 12-24 22:57 | 12-24 22:57 | turns error groups from Traces into reverts and fix-list entries |
| `pr-causes` | ⚪ not run yet | - | - | why pull requests got stuck, each week |

## GEL's own repository

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `auto-release` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51676244568) | 12-24 22:12 | 12-24 22:12 | releases GEL |
| `ci` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51687506756) | 12-24 23:36 | 12-24 23:36 | tests GEL |
| `dogfood` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51687506942) | 12-24 23:36 | 12-24 23:36 | runs the guards on GEL |
| `flisk-ci` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51687506938) | 12-24 23:36 | 12-24 23:36 | dependency review and CodeQL for GEL |
| `meta-eval` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51565639078) | 12-24 10:28 | 12-24 10:28 | checks each night that the guards are still right |
| `move-v1` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51676411408) | 12-24 22:13 | 12-24 22:13 | moves the v1 tag after a release |
| `site-deploy` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51681899539) | 12-24 22:54 | 12-24 22:54 | deploys gel.flisk.si |

## The states

- **failing**: the job's last finished run failed. **late**: its schedule passed and it did not run. **never ran**: older than 8 days and no run, or the workflow is missing.
- **stuck**: a pull request is open for 24 hours or more, or has a conflict. **waits for you**: by design a person merges it.
- **delivers nothing**: the guard has findings, and the fixer opened no pull request.
- **waits for the batch**: the guard has findings, and this fixer has no pull request of its own. The next `pin` change brings the fix to each repository.
- **stopped**: the fixer merged what it could. Findings are left and nothing merged for 48 hours: the rest needs a person or a better rule.
- **works**: something merged. **started**: opened, not merged yet. **nothing to do**: no findings and no pull request.

What goes in the batch and why: [ADR 0039](https://github.com/flisk-sh/gel/blob/main/docs/adr/0039-what-goes-in-the-batch-and-one-page-that-shows-every-job.md). What each fixer found over 30 days: [fix-report.md](fix-report.md).
