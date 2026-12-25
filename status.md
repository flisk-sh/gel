# What GEL is doing

Written 2026-12-25 19:38 UTC from GitHub, by `scripts/status.mjs`. Pull requests are the open ones, and those opened in the last 7 days.

**1 thing needs a fix, 0 wait for you, 4 stopped with 841 findings left, 87 fine.** Problems are at the top of each table.

## Goes in the batch

One pull request per repository (`gel/batch`) carries all of these. 703 opened, 561 of them with one change only.

| Change | State | Merged in a batch | Merged alone | Closed | Open | Last merge | Look at |
|---|---|---|---|---|---|---|---|
| `bench-refresh` | ✅ works | 8 | 63 | 0 | 0 | 12-24 19:23 |  |
| `ci-trim` | ✅ works | 6 | 94 | 2 | 0 | 12-24 01:04 |  |
| `codeowners` | ✅ works | 0 | 8 | 0 | 0 | 12-20 19:01 |  |
| `dependabot-alerts` | ✅ works | 0 | 16 | 1 | 0 | 12-23 00:36 |  |
| `deploy-event` | ✅ works | 0 | 15 | 0 | 0 | 12-19 23:57 |  |
| `deploy-workflow` | ✅ works | 0 | 14 | 1 | 0 | 12-21 17:13 |  |
| `icons` | ✅ works | 29 | 0 | 0 | 0 | 12-25 19:15 |  |
| `mcp-probe` | ✅ works | 0 | 14 | 0 | 0 | 12-20 23:55 |  |
| `pin` | ✅ works | 583 | 981 | 58 | 2 | 12-25 19:28 |  |
| `principles` | ✅ works | 54 | 0 | 0 | 0 | 12-25 19:28 |  |
| `safe-deploy` | ✅ works | 5 | 53 | 4 | 0 | 12-24 19:42 |  |
| `service-jwt` | ✅ works | 11 | 0 | 0 | 0 | 12-24 20:36 |  |
| `shared-pages` | ✅ works | 30 | 0 | 0 | 0 | 12-25 07:30 |  |
| `site-chrome` | ✅ works | 37 | 0 | 0 | 0 | 12-24 00:23 |  |
| `template-tags` | ✅ works | 2 | 0 | 0 | 0 | 12-25 13:34 |  |
| `third-party-hosts` | ✅ works | 9 | 0 | 6 | 0 | 12-22 22:38 |  |

## Does not go in the batch

Each has a pull request of its own, so one that fails holds back nothing else and one revert undoes it.

| Change | State | Who merges | Findings left | Merged | Closed | Open | Last merge | Look at |
|---|---|---|---|---|---|---|---|---|
| `crawl-trap` | 🔴 delivers nothing | a person | 1 | 0 | 0 | 0 | - |  |
| `docker-hardening` | 🟠 stopped | GEL | 526 | 33 | 1 | 0 | 12-22 21:04 |  |
| `frozen-install` | 🟠 stopped | GEL | 151 | 4 | 3 | 0 | 12-20 23:42 |  |
| `html-sanitization` | 🟠 stopped | GEL | 163 | 28 | 1 | 0 | 12-22 00:00 |  |
| `install-ignore-scripts` | 🟠 stopped | GEL | 1 | 39 | 1 | 0 | 12-22 06:49 |  |
| `bench-move` | ✅ works | GEL | - | 29 | 0 | 0 | 12-21 10:26 |  |
| `code-alerts, drafts` | ✅ works | a person | - | 2 | 21 | 0 | 12-22 16:28 |  |
| `code-alerts, known kinds` | ✅ works | GEL | - | 13 | 2 | 0 | 12-24 16:01 |  |
| `curl-https-only` | ✅ works | GEL | 39 | 21 | 0 | 0 | 12-24 01:35 |  |
| `dependabot-config` | ✅ works | GEL | 16 | 69 | 0 | 0 | 12-25 17:39 |  |
| `directory-policy` | ✅ works | GEL | 1144 | 10 | 0 | 0 | 12-24 01:11 |  |
| `endowment` | ✅ works | GEL | - | 14 | 0 | 0 | 12-21 18:00 |  |
| `flisk-files` | ✅ works | GEL | - | 5 | 0 | 0 | 12-23 00:41 |  |
| `mcp-server` | ✅ works | GEL | 0 | 23 | 0 | 0 | 12-25 12:55 |  |
| `package-metadata` | ✅ works | GEL | 423 | 42 | 0 | 0 | 12-25 01:28 |  |
| `privacy-page` | ✅ works | GEL | 4 | 82 | 3 | 0 | 12-25 19:06 |  |
| `redundant-npm-install` | ✅ works | GEL | 1 | 1 | 0 | 1 | 12-24 15:30 |  |
| `shell-install-scripts` | ✅ works | GEL | 6 | 21 | 0 | 0 | 12-23 21:17 |  |
| `sonar-patterns` | ✅ works | GEL | 110 | 33 | 0 | 0 | 12-24 16:24 |  |
| `vite-client-types` | ✅ works | GEL | 0 | 3 | 0 | 0 | 12-22 11:13 |  |
| `workflow-checkout-safety` | ✅ works | GEL | 0 | 1 | 0 | 0 | 12-20 19:56 |  |
| `workflow-global-install` | ✅ works | GEL | 0 | 16 | 0 | 0 | 12-22 11:57 |  |
| `workflow-job-permissions` | ✅ works | GEL | 0 | 17 | 0 | 0 | 12-23 21:09 |  |
| `workflow-pipe-to-shell` | ✅ works | GEL | 0 | 7 | 0 | 0 | 12-22 01:50 |  |
| `workflow-timeouts` | ✅ works | GEL | 0 | 27 | 0 | 0 | 12-23 23:34 |  |
| `wrangler-observability` | ✅ works | GEL | 1 | 30 | 1 | 0 | 12-24 22:38 |  |
| `crawl-loop` | ⚪ nothing to do | GEL | 0 | 0 | 0 | 0 | - |  |
| `pinned-actions` | ⚪ nothing to do | GEL | 0 | 0 | 0 | 0 | - |  |
| `promote-guards` | ⚪ nothing to do | a person | - | 0 | 0 | 0 | - |  |
| `promote-mcp-server` | ⚪ nothing to do | GEL | - | 0 | 0 | 0 | - |  |
| `shared-files` | ⚪ nothing to do | GEL | 0 | 0 | 0 | 0 | - |  |

## Jobs that open pull requests

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `autofix` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51830859150) | 12-25 18:41 | 12-25 18:41 | runs the guard fixers, one pull request per fixer and repository |
| `batch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51832427122) | 12-25 18:54 | 12-25 18:54 | puts every pending org change of a repository in one pull request |
| `bench-move` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51798733827) | 12-25 14:20 | 12-25 14:20 | moves a root bench/ folder to docs/bench/ |
| `bench-refresh` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51602603596) | 12-24 14:15 | 12-24 14:15 | fallback of the batch: fresh MCP measurements |
| `ci-trim` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51805107884) | 12-25 15:11 | 12-25 15:11 | fallback of the batch: CI cuts |
| `code-alerts` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51794280700) | 12-25 13:43 | 12-25 13:43 | CodeQL alerts no fixer covers, with GitHub's autofix |
| `codeowners` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51798326741) | 12-25 14:16 | 12-25 14:16 | fallback of the batch: code owners |
| `dependabot-alerts` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51831010542) | 12-25 18:42 | 12-25 18:42 | fallback of the batch: Dependabot alerts |
| `deploy-event` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51802341729) | 12-25 14:49 | 12-25 14:49 | fallback of the batch: deploy again after a token change |
| `deploy-workflow` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51809919478) | 12-25 15:50 | 12-25 15:50 | fallback of the batch: the shared deploy |
| `ensure-endowment` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51805060066) | 12-25 15:11 | 12-25 15:11 | turns the endowment check on in the pilot repositories |
| `flisk-files` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51210184311) | 12-23 00:38 | 12-23 00:38 | writes the example repositories' Dockerfiles again |
| `promote` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/50806058131) | 12-21 13:00 | 12-21 13:00 | proposes which guard may block |
| `safe-deploy` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51833455732) | 12-25 19:03 | 12-25 19:03 | fallback of the batch: roll back a broken deploy |

## Jobs that work on open pull requests

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `board-agent` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/46327804715) | 11-30 00:15 | 11-30 00:15 | an agent works on an issue when someone presses assign |
| `directory-sync` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/50549735616) | 12-19 22:46 | 12-19 22:46 | turns the Claude directory's findings into issues and fixes |
| `merge-green` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51831246298) | 12-25 18:44 | 12-25 18:44 | merges agent, Dependabot and org pull requests that are green |
| `pr-conflicts` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51836226837) | 12-25 19:25 | 12-25 19:25 | resolves conflicts on our own branches |
| `contributor-merged` | [⚪ nothing to do](https://github.com/flisk-sh/gel/actions/runs/51836227966) | 12-25 19:25 | - | thanks a contributor after a merge |

## Jobs that watch and report

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `fix-report` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51799242989) | 12-25 14:24 | 12-25 14:24 | writes this page and the fixers' numbers |
| `heartbeat` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51833990126) | 12-25 19:07 | 12-25 19:07 | starts the merge job when GitHub's schedule is late |
| `ledger` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51835896989) | 12-25 19:23 | 12-25 19:23 | tells the ledger what runs, and carries out its repairs |
| `needs-you` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51779786208) | 12-25 11:44 | 12-25 11:44 | the morning list for the owner |
| `nightly-coverage` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51832571860) | 12-25 18:55 | 12-25 18:55 | starts the MCP autofix again where the night missed a repository |
| `north-star-measure` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/50809160842) | 12-21 13:17 | 12-21 13:17 | measures GEL's own goal |
| `open-issues` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51831473812) | 12-25 18:46 | 12-25 18:46 | lists issues an agent can take |
| `person-deletes-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51794982510) | 12-25 13:49 | 12-25 13:49 | alarm when many people's data is deleted |
| `quota-gate` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51835164464) | 12-25 19:17 | 12-25 19:17 | bot check on a site whose traffic jumps |
| `quota-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51827154037) | 12-25 18:11 | 12-25 18:11 | alarm before the Workers request limit |
| `red-defaults` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51828301929) | 12-25 18:20 | 12-25 18:20 | lists repositories whose main is red |
| `ruleset-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51837223299) | 12-25 19:34 | 12-25 19:34 | checks that main still requires its checks |
| `schedule-watchdog` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51836252884) | 12-25 19:26 | 12-25 19:26 | starts scheduled jobs GitHub skipped, and watches the merge job |
| `site-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51790029884) | 12-25 13:09 | 12-25 13:09 | opens every live site in a browser |
| `sonar-parity` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/50807193189) | 12-21 13:06 | 12-21 13:06 | SonarCloud rules GEL misses |
| `startup-failures` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51802065821) | 12-25 14:47 | 12-25 14:47 | alarm for workflows GitHub refused to start |
| `trace-watch` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51829263626) | 12-25 18:28 | 12-25 18:28 | turns error groups from Traces into reverts and fix-list entries |
| `pr-causes` | ⚪ not run yet | - | - | why pull requests got stuck, each week |

## GEL's own repository

| Job | State | Last run | Last success | What it does |
|---|---|---|---|---|
| `auto-release` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51828255472) | 12-25 18:20 | 12-25 18:20 | releases GEL |
| `ci` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51836226828) | 12-25 19:25 | 12-25 19:25 | tests GEL |
| `dogfood` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51836226989) | 12-25 19:25 | 12-25 19:25 | runs the guards on GEL |
| `flisk-ci` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51834481596) | 12-25 19:11 | 12-25 19:11 | dependency review and CodeQL for GEL |
| `ledger-deploy` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51833534199) | 12-25 19:03 | 12-25 19:03 | deploys the ledger |
| `meta-eval` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51771955450) | 12-25 10:39 | 12-25 10:39 | checks each night that the guards are still right |
| `move-v1` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51828371525) | 12-25 18:21 | 12-25 18:21 | moves the v1 tag after a release |
| `site-deploy` | [✅ works](https://github.com/flisk-sh/gel/actions/runs/51833534178) | 12-25 19:03 | 12-25 19:03 | deploys gel.flisk.si |

## The states

- **failing**: the job's last finished run failed. **late**: its schedule passed and it did not run. **never ran**: older than 8 days and no run, or the workflow is missing.
- **stuck**: a pull request is open for 24 hours or more, or has a conflict. **waits for you**: by design a person merges it.
- **delivers nothing**: the guard has findings, and the fixer opened no pull request.
- **waits for the batch**: the guard has findings, and this fixer has no pull request of its own. The next `pin` change brings the fix to each repository.
- **stopped**: the fixer merged what it could. Findings are left and nothing merged for 48 hours: the rest needs a person or a better rule.
- **works**: something merged. **started**: opened, not merged yet. **nothing to do**: no findings and no pull request.

What goes in the batch and why: [ADR 0039](https://github.com/flisk-sh/gel/blob/main/docs/adr/0039-what-goes-in-the-batch-and-one-page-that-shows-every-job.md). What each fixer found over 30 days: [fix-report.md](fix-report.md).
