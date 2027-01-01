# What GEL's fixers did

Pull requests of the last 30 days. Written 2027-01-01T14:36:38.004Z by `scripts/fix-report.mjs`.

**615 of 635 fixes merged (97%), 20 closed without merging, 0 open, 1 reverted.**

**587 of the 635 finished ones were right the first time (92%).** The others were closed, undone, or merged after a reviewer asked for a change, somebody else added a commit or GEL built them again.

| Fixer | Findings left | In 7 days | Repos | Proposed | Merged | First try | Closed | Open | Reverted | Stuck |
|---|---|---|---|---|---|---|---|---|---|---|
| `directory-policy` | 1146 | +2 | 9 | 10 | 10 | 80% | 0 | 0 | 0 | 0 |
| `package-metadata` | 424 | +1 | 57 | 42 | 42 | 100% | 0 | 0 | 0 | 0 |
| `html-sanitization` | 197 | +54 | 39 | 31 | 30 | 87% | 1 | 0 | 1 | 0 |
| `sonar-patterns` | 117 | +16 | 22 | 47 | 47 | 98% | 0 | 0 | 0 | 0 |
| `third-party-hosts` | 49 | +11 | 18 | 0 | 0 | - | 0 | 0 | 0 | 0 |
| `docker-hardening` | 42 | -484 | 15 | 34 | 33 | 97% | 1 | 0 | 0 | 0 |
| `curl-https-only` | 41 | +2 | 13 | 23 | 23 | 96% | 0 | 0 | 0 | 0 |
| `frozen-install` | 19 | -132 | 7 | 7 | 4 | 43% | 3 | 0 | 0 | 0 |
| `dependabot-config` | 10 | -6 | 3 | 71 | 71 | 100% | 0 | 0 | 0 | 0 |
| `shell-install-scripts` | 7 | 0 | 1 | 21 | 21 | 100% | 0 | 0 | 0 | 0 |
| `mixed-words` | 5 | - | 1 | 7 | 5 | 57% | 2 | 0 | 0 | 0 |
| `stale-lockfile` | 4 | - | 1 | 1 | 1 | 100% | 0 | 0 | 0 | 0 |
| `wrangler-observability` | 3 | +2 | 3 | 32 | 31 | 94% | 1 | 0 | 0 | 0 |
| `file-url-path` | 2 | - | 2 | 18 | 17 | 72% | 1 | 0 | 0 | 0 |
| `install-ignore-scripts` | 2 | +1 | 2 | 40 | 39 | 90% | 1 | 0 | 0 | 0 |
| `privacy-page` | 1 | -2 | 1 | 101 | 93 | 88% | 8 | 0 | 0 | 0 |
| `shared-files` | 1 | +1 | 1 | 0 | 0 | - | 0 | 0 | 0 | 0 |
| `crawl-loop` | 0 | 0 | 0 | 1 | 0 | 0% | 1 | 0 | 0 | 0 |
| `crawl-trap` | 0 | 0 | 0 | 4 | 3 | 50% | 1 | 0 | 0 | 0 |
| `dependabot-lockfile` | 0 | - | 0 | 3 | 3 | 100% | 0 | 0 | 0 | 0 |
| `event-key` | 0 | - | 0 | 2 | 2 | 100% | 0 | 0 | 0 | 0 |
| `main-input-autofocus` | 0 | - | 0 | 4 | 4 | 75% | 0 | 0 | 0 | 0 |
| `mcp-server` | 0 | 0 | 0 | 24 | 24 | 92% | 0 | 0 | 0 | 0 |
| `path-outside` | 0 | - | 0 | 3 | 3 | 67% | 0 | 0 | 0 | 0 |
| `path-split` | 0 | - | 0 | 0 | 0 | - | 0 | 0 | 0 | 0 |
| `pinned-actions` | 0 | 0 | 0 | 32 | 32 | 100% | 0 | 0 | 0 | 0 |
| `redundant-npm-install` | 0 | -1 | 0 | 2 | 2 | 50% | 0 | 0 | 0 | 0 |
| `security-txt-expiry` | 0 | - | 0 | 2 | 2 | 100% | 0 | 0 | 0 | 0 |
| `vite-client-types` | 0 | 0 | 0 | 4 | 4 | 100% | 0 | 0 | 0 | 0 |
| `workflow-checkout-safety` | 0 | 0 | 0 | 2 | 2 | 50% | 0 | 0 | 0 | 0 |
| `workflow-global-install` | 0 | 0 | 0 | 16 | 16 | 100% | 0 | 0 | 0 | 0 |
| `workflow-job-permissions` | 0 | 0 | 0 | 17 | 17 | 100% | 0 | 0 | 0 | 0 |
| `workflow-pipe-to-shell` | 0 | 0 | 0 | 7 | 7 | 100% | 0 | 0 | 0 | 0 |
| `workflow-timeouts` | 0 | 0 | 0 | 27 | 27 | 100% | 0 | 0 | 0 | 0 |

Look at: `sonar-patterns` (16 more findings than 7 days ago); `directory-policy` (2 more findings than 7 days ago); `shared-files` (1 more findings than 7 days ago); `third-party-hosts` (11 more findings than 7 days ago); `install-ignore-scripts` (1 more findings than 7 days ago); `curl-https-only` (2 more findings than 7 days ago); `html-sanitization` (1 reverted, 54 more findings than 7 days ago); `package-metadata` (1 more findings than 7 days ago); `wrangler-observability` (2 more findings than 7 days ago).

Findings come from Cilytics, which shows public repositories. A closed pull request is one a person or GEL itself took back.
