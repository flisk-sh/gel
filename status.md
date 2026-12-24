# What GEL is doing

Written 2026-12-24 14:33 UTC from GitHub, by `scripts/status.mjs`. Pull requests are the open ones, and those opened in the last 7 days.

**3 things need a fix, 1 waits for you, 3 stopped with 307 findings left, 78 fine.** Problems are at the top of each table.

## Goes in the batch

One pull request per repository (`gel/batch`) carries all of these. 550 opened, 463 of them with one change only.

| Change | State | Merged in a batch | Merged alone | Closed | Open | Last merge | Look at |
|---|---|---|---|---|---|---|---|
| `bench-refresh` | ✅ works | 8 | 62 | 0 | 1 | 12-24 14:22 |  |
| `ci-trim` | ✅ works | 6 | 94 | 2 | 0 | 12-24 01:04 |  |
| `codeowners` | ✅ works | 0 | 8 | 0 | 0 | 12-20 19:01 |  |
| `dependabot-alerts` | ✅ works | 0 | 16 | 1 | 0 | 12-23 00:36 |  |
| `deploy-event` | ✅ works | 0 | 15 | 0 | 0 | 12-19 23:57 |  |
| `deploy-workflow` | ✅ works | 0 | 14 | 1 | 0 | 12-21 17:13 |  |
| `icons` | ✅ works | 9 | 0 | 0 | 0 | 12-22 13:38 |  |
| `mcp-probe` | ✅ works | 0 | 14 | 0 | 0 | 12-20 23:55 |  |
| `pin` | ✅ works | 466 | 1005 | 56 | 2 | 12-24 14:05 |  |
| `safe-deploy` | ✅ works | 4 | 52 | 4 | 0 | 12-23 22:47 |  |
| `shared-pages` | ✅ works | 29 | 0 | 0 | 0 | 12-23 15:36 |  |
| `site-chrome` | ✅ works | 37 | 0 | 0 | 0 | 12-24 00:23 |  |
| `third-party-hosts` | ✅ works | 9 | 0 | 6 | 0 | 12-22 22:38 |  |

## Does not go in the batch

Each has a pull request of its own, so one that fails holds back nothing else and one revert undoes it.

| Change | State | Who merges | Findings left | Merged | Closed | Open | Last merge | Look at |
|---|---|---|---|---|---|---|---|---|
| `pinned-actions` | 🔴 delivers nothing | GEL | 1 | 0 | 0 | 0 | - |  |
| `redundant-npm-install` | 🔴 delivers nothing | GEL | 1 | 0 | 0 | 0 | - |  |
| `shared-files` | 🔴 delivers nothing | GEL | 4 | 0 | 0 | 0 | - |  |
| `wrangler-observability` | 🟡 waits for you | a person | 25 | 8 | 0 | 10 | 12-23 23:13 | [eol-check#37](https://redirect.github.com/flisk-sh/eol-check/pull/37), [link-preview#34](https://redirect.github.com/flisk-sh/link-preview/pull/34), [mail-score#28](https://redirect.github.com/flisk-sh/mail-score/pull/28), [pin-check#36](https://redirect.github.com/flisk-sh/pin-check/pull/36), [library#47](https://redirect.github.com/flisk-sh/library/pull/47), [traces#88](https://redirect.github.com/flisk-sh/traces/pull/88), 4 more |
| `frozen-install` | 🟠 stopped | GEL | 165 | 4 | 3 | 0 | 12-20 23:42 |  |
| `html-sanitization` | 🟠 stopped | GEL | 141 | 28 | 1 | 0 | 12-22 00:00 |  |
| `install-ignore-scripts` | 🟠 stopped | GEL | 1 | 39 | 1 | 0 | 12-22 06:49 |  |
| `bench-move` | ✅ works | GEL | - | 29 | 0 | 0 | 12-21 10:26 |  |
| `code-alerts, drafts` | ✅ works | a person | - | 2 | 21 | 0 | 12-22 16:28 |  |
| `code-alerts, known kinds` | ✅ works | GEL | - | 12 | 2 | 1 | 12-22 15:04 |  |
| `curl-https-only` | ✅ works | GEL | 39 | 21 | 0 | 0 | 12-24 01:35 |  |
| `dependabot-config` | ✅ works | GEL | 17 | 67 | 0 | 0 | 12-24 01:44 |  |
| `directory-policy` | ✅ works | GEL | 1144 | 10 | 0 | 0 | 12-24 01:11 |  |
| `docker-hardening` | ✅ works | GEL | 527 | 33 | 1 | 0 | 12-22 21:04 |  |
| `endowment` | ✅ works | GEL | - | 14 | 0 | 0 | 12-21 18:00 |  |
| `flisk-files` | ✅ works | GEL | - | 5 | 0 | 0 | 12-23 00:41 |  |
| `mcp-server` | ✅ works | GEL | 0 | 22 | 0 | 0 | 12-21 21:48 |  |
| `package-metadata` | ✅ works | GEL | 420 | 41 | 0 | 0 | 12-24 01:47 |  |
| `privacy-page` | ✅ works | GEL | 0 | 72 | 2 | 0 | 12-23 23:12 |  |
| `shell-install-scripts` | ✅ works | GEL | 6 | 21 | 0 | 0 | 12-23 21:17 |  |
| `sonar-patterns` | ✅ works | GEL | 103 | 33 | 0 | 1 | 12-24 13:19 |  |
| `vite-client-types` | ✅ works | GEL | 0 | 3 | 0 | 0 | 12-22 11:13 |  |
| `workflow-checkout-safety` | ✅ works | GEL | 0 | 1 | 0 | 0 | 12-20 19:56 |  |
| `workflow-global-install` | ✅ works | GEL | 0 | 16 | 0 | 0 | 12-22 11:57 |  |
| `workflow-job-permissions` | ✅ works | GEL | 0 | 17 | 0 | 0 | 12-23 21:09 |  |
| `workflow-pipe-to-shell` | ✅ works | GEL | 0 | 7 | 0 | 0 | 12-22 01:50 |  |
| `workflow-timeouts` | ✅ works | GEL | 1 | 27 | 0 | 0 | 12-23 23:34 |  |
| `crawl-loop` | ⚪ nothing to do | GEL | 0 | 0 | 0 | 0 | - |  |
| `crawl-trap` | ⚪ nothing to do | a person | 0 | 0 | 0 | 0 | - |  |
| `promote-guards` | ⚪ nothing to do | a person | - | 0 | 0 | 0 | - |  |
| `promote-mcp-server` | ⚪ nothing to do | GEL | - | 0 | 0 | 0 | - |  |

## Jobs that open pull requests

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `autofix` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51600793984) | 12-24 14:05 | 12-24 14:05 | runs the guard fixers, one pull request per fixer and repository |
| `batch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51590698885) | 12-24 13:03 | 12-24 13:03 | puts every pending org change of a repository in one pull request |
| `bench-move` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51604214018) | 12-24 14:25 | 12-24 14:25 | moves a root bench/ folder to docs/bench/ |
| `bench-refresh` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51602603596) | 12-24 14:15 | 12-24 14:15 | fallback of the batch: fresh MCP measurements |
| `ci-trim` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51545534909) | 12-24 08:27 | 12-24 08:27 | fallback of the batch: CI cuts |
| `code-alerts` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51598354344) | 12-24 13:50 | 12-24 13:50 | CodeQL alerts no fixer covers, with GitHub's autofix |
| `codeowners` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51603433152) | 12-24 14:20 | 12-24 14:20 | fallback of the batch: code owners |
| `dependabot-alerts` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51588250726) | 12-24 12:48 | 12-24 12:48 | fallback of the batch: Dependabot alerts |
| `deploy-event` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51540545658) | 12-24 07:56 | 12-24 07:56 | fallback of the batch: deploy again after a token change |
| `deploy-workflow` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51550532979) | 12-24 08:58 | 12-24 08:58 | fallback of the batch: the shared deploy |
| `ensure-endowment` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51543011383) | 12-24 08:12 | 12-24 08:12 | turns the endowment check on in the pilot repositories |
| `flisk-files` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51210184311) | 12-23 00:38 | 12-23 00:38 | writes the example repositories' Dockerfiles again |
| `promote` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/50806058131) | 12-21 13:00 | 12-21 13:00 | proposes which guard may block |
| `safe-deploy` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51604725944) | 12-24 14:28 | 12-24 14:28 | fallback of the batch: roll back a broken deploy |

## Jobs that work on open pull requests

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `board-agent` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/46327804715) | 11-30 00:15 | 11-30 00:15 | an agent works on an issue when someone presses assign |
| `directory-sync` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/50549735616) | 12-19 22:46 | 12-19 22:46 | turns the Claude directory's findings into issues and fixes |
| `merge-green` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51603353868) | 12-24 14:20 | 12-24 14:20 | merges agent, Dependabot and org pull requests that are green |
| `pr-conflicts` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51562248795) | 12-24 10:07 | 12-24 10:07 | resolves conflicts on our own branches |
| `contributor-merged` | [⚪ nothing to do](https://github.com/flisk-sh/gel/actions/runs/51481109311) | 12-24 01:18 | - | thanks a contributor after a merge |

## Jobs that watch and report

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `fix-report` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51540514035) | 12-24 07:56 | 12-24 07:56 | writes this page and the fixers' numbers |
| `heartbeat` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51600754073) | 12-24 14:04 | 12-24 14:04 | starts the merge job when GitHub's schedule is late |
| `needs-you` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51579193466) | 12-24 11:51 | 12-24 11:51 | the morning list for the owner |
| `nightly-coverage` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51593235144) | 12-24 13:18 | 12-24 13:18 | starts the MCP autofix again where the night missed a repository |
| `north-star-measure` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/50809160842) | 12-21 13:17 | 12-21 13:17 | measures GEL's own goal |
| `open-issues` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51590746633) | 12-24 13:03 | 12-24 13:03 | lists issues an agent can take |
| `person-deletes-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51597948935) | 12-24 13:47 | 12-24 13:47 | alarm when many people's data is deleted |
| `quota-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51596229076) | 12-24 13:37 | 12-24 13:37 | alarm before the Workers request limit |
| `red-defaults` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51603463155) | 12-24 14:20 | 12-24 14:20 | lists repositories whose main is red |
| `ruleset-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51605479052) | 12-24 14:32 | 12-24 14:32 | checks that main still requires its checks |
| `schedule-watchdog` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51605478435) | 12-24 14:32 | 12-24 14:32 | starts scheduled jobs GitHub skipped |
| `site-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51593260510) | 12-24 13:18 | 12-24 13:18 | opens every live site in a browser |
| `sonar-parity` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/50807193189) | 12-21 13:06 | 12-21 13:06 | SonarCloud rules GEL misses |
| `startup-failures` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51540579139) | 12-24 07:56 | 12-24 07:56 | alarm for workflows GitHub refused to start |
| `pr-causes` | ⚪ not run yet | - | - | why pull requests got stuck, each week |

## GEL's own repository

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `auto-release` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51588375607) | 12-24 12:48 | 12-24 12:48 | releases GEL |
| `ci` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51481109522) | 12-24 01:18 | 12-24 01:18 | tests GEL |
| `dogfood` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51481109883) | 12-24 01:18 | 12-24 01:18 | runs the guards on GEL |
| `flisk-ci` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51481109937) | 12-24 01:18 | 12-24 01:18 | dependency review and CodeQL for GEL |
| `meta-eval` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51565639078) | 12-24 10:28 | 12-24 10:28 | checks each night that the guards are still right |
| `move-v1` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51505838093) | 12-24 04:04 | 12-24 04:04 | moves the v1 tag after a release |
| `site-deploy` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51480285074) | 12-24 01:13 | 12-24 01:13 | deploys gel.flisk.si |

## The states

- **failing**: the job's last finished run failed. **late**: its schedule passed and it did not run. **never ran**: older than 8 days and no run.
- **stuck**: a pull request is open for 24 hours or more, or has a conflict. **waits for you**: by design a person merges it.
- **delivers nothing**: the guard has findings, and the fixer opened no pull request.
- **stopped**: the fixer merged what it could. Findings are left and nothing merged for 48 hours: the rest needs a person or a better rule.
- **works**: something merged. **started**: opened, not merged yet. **nothing to do**: no findings and no pull request.

What goes in the batch and why: [ADR 0039](https://github.com/flisk-sh/gel/blob/main/docs/adr/0039-what-goes-in-the-batch-and-one-page-that-shows-every-job.md). What each fixer found over 30 days: [fix-report.md](fix-report.md).
