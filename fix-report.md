# What GEL's fixers did

Pull requests of the last 30 days. Written 2026-12-27T02:59:51.487Z by `scripts/fix-report.mjs`.

**574 of 589 fixes merged (97%), 13 closed without merging, 2 open, 0 reverted.**

**549 of the 587 finished ones were right the first time (94%).** The others were closed, or merged after a reviewer asked for a change, somebody else added a commit or GEL built them again.

| Fixer | Findings left | In 7 days | Repos | Proposed | Merged | First try | Closed | Open | Reverted | Stuck |
|---|---|---|---|---|---|---|---|---|---|---|
| `directory-policy` | 1146 | - | 9 | 10 | 10 | 80% | 0 | 0 | 0 | 0 |
| `docker-hardening` | 526 | - | 18 | 34 | 33 | 97% | 1 | 0 | 0 | 0 |
| `package-metadata` | 424 | - | 56 | 42 | 42 | 100% | 0 | 0 | 0 | 0 |
| `html-sanitization` | 167 | - | 30 | 29 | 28 | 90% | 1 | 0 | 0 | 0 |
| `sonar-patterns` | 110 | - | 20 | 46 | 46 | 98% | 0 | 0 | 0 | 0 |
| `curl-https-only` | 39 | - | 13 | 21 | 21 | 95% | 0 | 0 | 0 | 0 |
| `third-party-hosts` | 38 | - | 8 | 0 | 0 | - | 0 | 0 | 0 | 0 |
| `frozen-install` | 29 | - | 11 | 7 | 4 | 43% | 3 | 0 | 0 | 0 |
| `dependabot-config` | 10 | - | 3 | 69 | 69 | 100% | 0 | 0 | 0 | 0 |
| `shell-install-scripts` | 7 | - | 1 | 21 | 21 | 100% | 0 | 0 | 0 | 0 |
| `file-url-path` | 6 | - | 4 | 12 | 10 | 64% | 1 | 1 | 0 | 0 |
| `install-ignore-scripts` | 1 | - | 1 | 40 | 39 | 90% | 1 | 0 | 0 | 0 |
| `wrangler-observability` | 1 | - | 1 | 31 | 30 | 97% | 1 | 0 | 0 | 0 |
| `crawl-loop` | 0 | - | 0 | 1 | 0 | 0% | 1 | 0 | 0 | 0 |
| `crawl-trap` | 0 | - | 0 | 3 | 3 | 67% | 0 | 0 | 0 | 0 |
| `mcp-server` | 0 | - | 0 | 23 | 23 | 91% | 0 | 0 | 0 | 0 |
| `path-outside` | 0 | - | 0 | 3 | 3 | 67% | 0 | 0 | 0 | 0 |
| `pinned-actions` | 0 | - | 0 | 37 | 37 | 92% | 0 | 0 | 0 | 0 |
| `privacy-page` | 0 | - | 0 | 87 | 82 | 92% | 4 | 1 | 0 | 0 |
| `redundant-npm-install` | 0 | - | 0 | 2 | 2 | 50% | 0 | 0 | 0 | 0 |
| `security-txt-expiry` | 0 | - | 0 | 0 | 0 | - | 0 | 0 | 0 | 0 |
| `shared-files` | 0 | - | 0 | 0 | 0 | - | 0 | 0 | 0 | 0 |
| `stale-lockfile` | 0 | - | 0 | 0 | 0 | - | 0 | 0 | 0 | 0 |
| `vite-client-types` | 0 | - | 0 | 3 | 3 | 100% | 0 | 0 | 0 | 0 |
| `workflow-checkout-safety` | 0 | - | 0 | 1 | 1 | 0% | 0 | 0 | 0 | 0 |
| `workflow-global-install` | 0 | - | 0 | 16 | 16 | 100% | 0 | 0 | 0 | 0 |
| `workflow-job-permissions` | 0 | - | 0 | 17 | 17 | 100% | 0 | 0 | 0 | 0 |
| `workflow-pipe-to-shell` | 0 | - | 0 | 7 | 7 | 100% | 0 | 0 | 0 | 0 |
| `workflow-timeouts` | 0 | - | 0 | 27 | 27 | 100% | 0 | 0 | 0 | 0 |

Nothing was reverted. The 7-day change needs a week of history first.

Findings come from Cilytics, which shows public repositories. A closed pull request is one a person or GEL itself took back.
