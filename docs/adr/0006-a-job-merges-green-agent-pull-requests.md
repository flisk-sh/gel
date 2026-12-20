# A scheduled job merges green agent pull requests

## Context

People were asked to click merge on every pull request an agent opened. `gh pr merge --auto` does not do it safely: an org admin bypasses the required checks, so it merges before they finish, and most repos require only the GEL check, not their tests.

## Decision

`scripts/merge-green.mjs` runs on a schedule and squash merges `claude/*` pull requests with the flisk-gel App once every check run and status on the head commit passed. `secrets`, `gel` and `.github` are excluded (in `gel`, a `claude/gel-guard-*` branch that touches only guard files is merged: the unattended weekly task writes these, and merging them itself it did not wait for red checks, gel#249), and drafts and the `hold` label keep a pull request open.

## Alternatives

Auto-merge per repo (merges before tests); a workflow in every repo (needs the App key everywhere, and merges by `GITHUB_TOKEN` start no deploy); a script on one laptop (stops when it is off).

## Consequences

A green agent pull request reaches production with no human look. GitHub runs schedules late, so it can take hours unless the workflow is dispatched. A pull request that needs a decision must be opened as a draft.
