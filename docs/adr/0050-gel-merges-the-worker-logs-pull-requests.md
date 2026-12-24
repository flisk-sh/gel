# GEL merges the Worker logs pull requests

Date: 2026-12-24. Status: accepted. Replaces "a person merges it" in [ADR 0025](0025-worker-logs-are-turned-on-without-request-records.md);
what is stored stays as decided there.

## Context

ADR 0025 left the merge of each `gel/fix-wrangler-observability` pull request to a person until the owner had read the first ones. The waiting
ones filled the cap on open pull requests, so the fixer stopped opening new ones (flisk-sh/gel#597). By 2026-12-24, 37 of them were merged and no
revert was found.

## Decision

- `autoMerge` is true for `wrangler-observability`: the merge job lands its pull request once every check is green
  ([ADR 0038](0038-the-merge-job-lands-the-autofix-pull-requests.md)).
- The pull request text no longer hands it to a person: the merge job holds any pull request that says so.
- The fixer still does not run on someone else's pull request, and private repositories are still left out.

## Alternatives

- A person keeps merging: each pull request adds the same table, so reading one more tells nothing new, and the queue stops the fixer.
- A higher cap: more pull requests wait for the same person.

## Consequences

- A pull request's checks do not deploy the Worker, so a broken deploy shows after the merge. Reverting the commit undoes it.
- A new Worker starts to keep errors and console lines, for up to 7 days, without anyone being asked.
- A repository opts out with any mention of observability in its config, a comment included. The `hold` label keeps one pull request open.
