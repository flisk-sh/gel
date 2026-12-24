# Worker logs are turned on without request records

Date: 2026-12-23. Status: accepted. GEL merges these pull requests since 2026-12-24, see the last section. Follows [ADR 0024](0024-config-gaps-are-fixed-by-rule-in-the-autofix-loop.md).

## Context

`wrangler-observability` reports 34 org repos whose Workers keep no logs, so an error in production cannot be read later. Turning
logs on is different from the other config gaps: it changes a production config, and it starts to store something. By default
Cloudflare also keeps an invocation log per request, with the request and its metadata, for up to 7 days.

## Decision

- The fixer adds `[observability.logs]` with `enabled = true` and `invocation_logs = false`: errors and console lines, no record of
  every request. Whether to keep request records is a person's choice per Worker.
- Any mention of observability in the config, a comment or `false` included, is left alone. So are Pages projects and Workers with
  no `main`.
- A person merges these pull requests (`autoMerge: false`), and the fixer does not run on a pull request, where its commit would
  merge with the rest. The owner may promote it after reading the first ones.
- The guard accepts `observability.logs.enabled` too: `observability.enabled` is short for it.

## Alternatives

- `observability.enabled = true` alone, as some repos have: stores a record of each visit in 33 repos at once, which no privacy page
  says.
- Merge by itself: the dry run was clean (33 of 33 repos, 35 configs, each equal to the old one plus this table), but a pull
  request's checks do not deploy the Worker.

## Consequences

- Console lines are stored for up to 7 days. Of the 84 found in the Workers' own source, a search for personal data found one that
  writes a GitHub login on purpose (fleet, `src/service-callers.js`). A new line that logs personal data would be stored too.
- The free plan takes 500 MB of logs a day for the whole account. Without request records only errors and console lines count.
- At most 10 of these pull requests wait at once; the rest follow as they are merged or closed.

## Changed on 2026-12-24: the fixer finds the Workers itself

Eleven Workers still had no logs. Three waited for a person to merge the pull request. Those three also filled the cap of a run started by hand
(3 open at once; a scheduled run has 10), so two more waited behind them. The other six were never seen: the fixer took its list from Cilytics,
which knows a repository only when it runs GEL with this guard, and most of the six do not run GEL.

Now the fixer searches the organization for Wrangler configs, in any folder, and reads each one. Private repositories are left out, because the
log of this job is public: a person turns their logs on. A person still merges each pull request.

## Changed on 2026-12-24: GEL merges them

The owner read the first pull requests and promoted the fixer. 37 of them were merged, and no revert was found. `autoMerge` is now
true: the merge job lands a pull request on `gel/fix-wrangler-observability` once every check is green (ADR 0038). This replaces "a person merges"
in the decision and in the section above.

- What is stored does not change: errors and console lines, no record of every request.
- The fixer still does not run on someone else's pull request, and private repositories are still left out.
- A pull request's checks do not deploy the Worker. A broken deploy shows after the merge; reverting the commit undoes it.
- A repository opts out with any mention of observability in its config, a comment included. The `hold` label keeps one pull request open.
