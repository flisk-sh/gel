# What GEL's fixers did

Pull requests of the last 30 days. Written 2026-12-29T20:59:05.476Z by `scripts/fix-report.mjs`.

**593 of 610 fixes merged (97%), 16 closed without merging, 1 open, 1 reverted.**

**565 of the 609 finished ones were right the first time (93%).** The others were closed, undone, or merged after a reviewer asked for a change, somebody else added a commit or GEL built them again.

| Fixer | Findings left | In 7 days | Repos | Proposed | Merged | First try | Closed | Open | Reverted | Stuck |
|---|---|---|---|---|---|---|---|---|---|---|
| `directory-policy` | 1146 | - | 9 | 10 | 10 | 80% | 0 | 0 | 0 | 0 |
| `docker-hardening` | 754 | - | 18 | 34 | 33 | 97% | 1 | 0 | 0 | 0 |
| `package-metadata` | 423 | - | 56 | 42 | 42 | 100% | 0 | 0 | 0 | 0 |
| `html-sanitization` | 186 | - | 38 | 29 | 28 | 86% | 1 | 0 | 1 | 0 |
| `sonar-patterns` | 116 | - | 21 | 47 | 47 | 98% | 0 | 0 | 0 | 0 |
| `third-party-hosts` | 49 | - | 18 | 0 | 0 | - | 0 | 0 | 0 | 0 |
| `curl-https-only` | 40 | - | 13 | 23 | 23 | 96% | 0 | 0 | 0 | 0 |
| `frozen-install` | 18 | - | 6 | 7 | 4 | 43% | 3 | 0 | 0 | 0 |
| `dependabot-config` | 10 | - | 3 | 69 | 69 | 100% | 0 | 0 | 0 | 0 |
| `shell-install-scripts` | 7 | - | 1 | 21 | 21 | 100% | 0 | 0 | 0 | 0 |
| `shared-files` | 5 | - | 3 | 0 | 0 | - | 0 | 0 | 0 | 0 |
| `file-url-path` | 2 | - | 2 | 14 | 13 | 64% | 1 | 0 | 0 | 0 |
| `wrangler-observability` | 2 | - | 2 | 32 | 31 | 94% | 1 | 0 | 0 | 0 |
| `install-ignore-scripts` | 1 | - | 1 | 40 | 39 | 90% | 1 | 0 | 0 | 0 |
| `privacy-page` | 1 | - | 1 | 97 | 89 | 90% | 7 | 1 | 0 | 0 |
| `crawl-loop` | 0 | - | 0 | 1 | 0 | 0% | 1 | 0 | 0 | 0 |
| `crawl-trap` | 0 | - | 0 | 3 | 3 | 67% | 0 | 0 | 0 | 0 |
| `dependabot-lockfile` | 0 | - | 0 | 0 | 0 | - | 0 | 0 | 0 | 0 |
| `mcp-server` | 0 | - | 0 | 24 | 24 | 92% | 0 | 0 | 0 | 0 |
| `path-outside` | 0 | - | 0 | 3 | 3 | 67% | 0 | 0 | 0 | 0 |
| `pinned-actions` | 0 | - | 0 | 37 | 37 | 92% | 0 | 0 | 0 | 0 |
| `redundant-npm-install` | 0 | - | 0 | 2 | 2 | 50% | 0 | 0 | 0 | 0 |
| `security-txt-expiry` | 0 | - | 0 | 2 | 2 | 100% | 0 | 0 | 0 | 0 |
| `stale-lockfile` | 0 | - | 0 | 1 | 1 | 100% | 0 | 0 | 0 | 0 |
| `vite-client-types` | 0 | - | 0 | 4 | 4 | 100% | 0 | 0 | 0 | 0 |
| `workflow-checkout-safety` | 0 | - | 0 | 1 | 1 | 0% | 0 | 0 | 0 | 0 |
| `workflow-global-install` | 0 | - | 0 | 16 | 16 | 100% | 0 | 0 | 0 | 0 |
| `workflow-job-permissions` | 0 | - | 0 | 17 | 17 | 100% | 0 | 0 | 0 | 0 |
| `workflow-pipe-to-shell` | 0 | - | 0 | 7 | 7 | 100% | 0 | 0 | 0 | 0 |
| `workflow-timeouts` | 0 | - | 0 | 27 | 27 | 100% | 0 | 0 | 0 | 0 |

Look at: `html-sanitization` (1 reverted).

Findings come from Cilytics, which shows public repositories. A closed pull request is one a person or GEL itself took back.
