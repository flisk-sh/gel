# What GEL's fixers did

Pull requests of the last 30 days. Written 2026-12-30T20:24:35.926Z by `scripts/fix-report.mjs`.

**605 of 623 fixes merged (97%), 16 closed without merging, 2 open, 1 reverted.**

**576 of the 621 finished ones were right the first time (93%).** The others were closed, undone, or merged after a reviewer asked for a change, somebody else added a commit or GEL built them again.

| Fixer | Findings left | In 7 days | Repos | Proposed | Merged | First try | Closed | Open | Reverted | Stuck |
|---|---|---|---|---|---|---|---|---|---|---|
| `directory-policy` | 1146 | -269 | 9 | 10 | 10 | 80% | 0 | 0 | 0 | 0 |
| `docker-hardening` | 754 | +227 | 18 | 34 | 33 | 97% | 1 | 0 | 0 | 0 |
| `package-metadata` | 423 | -342 | 56 | 42 | 42 | 100% | 0 | 0 | 0 | 0 |
| `html-sanitization` | 188 | +29 | 39 | 30 | 29 | 87% | 1 | 0 | 1 | 0 |
| `sonar-patterns` | 117 | -122 | 22 | 47 | 47 | 98% | 0 | 0 | 0 | 0 |
| `third-party-hosts` | 49 | +13 | 18 | 0 | 0 | - | 0 | 0 | 0 | 0 |
| `curl-https-only` | 40 | -4 | 13 | 23 | 23 | 96% | 0 | 0 | 0 | 0 |
| `frozen-install` | 18 | -147 | 6 | 7 | 4 | 43% | 3 | 0 | 0 | 0 |
| `dependabot-config` | 10 | -52 | 3 | 69 | 69 | 100% | 0 | 0 | 0 | 0 |
| `shared-files` | 7 | +7 | 7 | 0 | 0 | - | 0 | 0 | 0 | 0 |
| `shell-install-scripts` | 7 | +1 | 1 | 21 | 21 | 100% | 0 | 0 | 0 | 0 |
| `mixed-words` | 5 | - | 1 | 5 | 5 | 80% | 0 | 0 | 0 | 0 |
| `stale-lockfile` | 4 | - | 1 | 1 | 1 | 100% | 0 | 0 | 0 | 0 |
| `file-url-path` | 3 | - | 3 | 15 | 14 | 67% | 1 | 0 | 0 | 0 |
| `wrangler-observability` | 3 | -28 | 3 | 32 | 31 | 94% | 1 | 0 | 0 | 0 |
| `privacy-page` | 2 | +2 | 2 | 98 | 89 | 90% | 7 | 2 | 0 | 0 |
| `install-ignore-scripts` | 1 | 0 | 1 | 40 | 39 | 90% | 1 | 0 | 0 | 0 |
| `crawl-loop` | 0 | - | 0 | 1 | 0 | 0% | 1 | 0 | 0 | 0 |
| `crawl-trap` | 0 | 0 | 0 | 3 | 3 | 67% | 0 | 0 | 0 | 0 |
| `dependabot-lockfile` | 0 | - | 0 | 2 | 2 | 100% | 0 | 0 | 0 | 0 |
| `event-key` | 0 | - | 0 | 0 | 0 | - | 0 | 0 | 0 | 0 |
| `main-input-autofocus` | 0 | - | 0 | 3 | 3 | 100% | 0 | 0 | 0 | 0 |
| `mcp-server` | 0 | 0 | 0 | 24 | 24 | 92% | 0 | 0 | 0 | 0 |
| `path-outside` | 0 | - | 0 | 3 | 3 | 67% | 0 | 0 | 0 | 0 |
| `path-split` | 0 | - | 0 | 0 | 0 | - | 0 | 0 | 0 | 0 |
| `pinned-actions` | 0 | -1 | 0 | 37 | 37 | 92% | 0 | 0 | 0 | 0 |
| `redundant-npm-install` | 0 | - | 0 | 2 | 2 | 50% | 0 | 0 | 0 | 0 |
| `security-txt-expiry` | 0 | - | 0 | 2 | 2 | 100% | 0 | 0 | 0 | 0 |
| `vite-client-types` | 0 | 0 | 0 | 4 | 4 | 100% | 0 | 0 | 0 | 0 |
| `workflow-checkout-safety` | 0 | 0 | 0 | 1 | 1 | 0% | 0 | 0 | 0 | 0 |
| `workflow-global-install` | 0 | 0 | 0 | 16 | 16 | 100% | 0 | 0 | 0 | 0 |
| `workflow-job-permissions` | 0 | 0 | 0 | 17 | 17 | 100% | 0 | 0 | 0 | 0 |
| `workflow-pipe-to-shell` | 0 | 0 | 0 | 7 | 7 | 100% | 0 | 0 | 0 | 0 |
| `workflow-timeouts` | 0 | -21 | 0 | 27 | 27 | 100% | 0 | 0 | 0 | 0 |

Look at: `shared-files` (7 more findings than 7 days ago); `privacy-page` (2 more findings than 7 days ago); `third-party-hosts` (13 more findings than 7 days ago); `docker-hardening` (227 more findings than 7 days ago); `shell-install-scripts` (1 more findings than 7 days ago); `html-sanitization` (1 reverted, 29 more findings than 7 days ago).

Findings come from Cilytics, which shows public repositories. A closed pull request is one a person or GEL itself took back.
