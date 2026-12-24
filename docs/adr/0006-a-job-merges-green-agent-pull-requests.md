# A scheduled job merges green agent pull requests

## Context

People were asked to click merge on every pull request an agent opened. `gh pr merge --auto` does not do it safely: an org admin bypasses the required checks, so it merges before they finish, and most repos require only the GEL check, not their tests.

## Decision

`scripts/merge-green.mjs` runs on a schedule and squash merges `claude/*` pull requests with the flisk-gel App once every check run and status on the head commit passed. Only `secrets` is excluded (`gel` and `.github` were too until 2026-12-20, when the owner chose no manual merges over a human look at changes that reach every repository), and drafts and the `hold` label keep a pull request open.

Since 2026-12-24 only the owner's account (`AGENT_AUTHOR`, or `--author`) and GEL may have pushed to such a branch, by GitHub's push record (`pushedOnlyBy`, ADR 0014). Before, the branch name and the pull request's author decided, so a commit anyone with write access added to an open one merged by itself. The rule was tried on 269 of our own `claude/*` pull requests in `gel`, `chat`, `learn` and `flisk-cli`, opened since 2026-12-20: it holds none of them. All our agents push as one account; one that gets an account of its own must be added first, or a person merges its pull requests.

## Alternatives

Auto-merge per repo (merges before tests); a workflow in every repo (needs the App key everywhere, and merges by `GITHUB_TOKEN` start no deploy); a script on one laptop (stops when it is off).

## Consequences

A green agent pull request reaches production with no human look. GitHub runs schedules late, so it can take hours unless the workflow is dispatched. A pull request that needs a decision must be opened as a draft.

## Dependabot updates

The same job merges Dependabot pull requests, the backlog included, at most one per repository and ten per run, so each deploy can be traced to one update. It needs a passing test or build check no older than a week (an older one gets the base merged in first). A runtime major version, a grouped update it cannot read, and `pages` stay open.

The org job's own pull requests (`gel/bump-pin` and the others in `ORG_JOBS`, `lib/merge-green.mjs`) are merged by the same job. They used to arm auto-merge, which let a failing check that is not required reach the default branch, and a job cannot merge its own PR later: it moves the branch again before the checks finish. Only GEL's accounts may have pushed to such a branch (ADR 0014); one a person pushed to is that person's to merge.

Since 2026-12-20 the pull requests opened before the job merge too, at the owner's request: at most three an hour, one per repository, only when the default branch has no failed check, and a branch behind its base is updated first so its checks judge what would ship.
