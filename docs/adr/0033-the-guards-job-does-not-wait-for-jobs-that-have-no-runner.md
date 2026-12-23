# The guards job does not wait for jobs that have no runner

Date: 2026-12-23. Status: accepted.

## Context

`GEL guards` waits up to 6 minutes for the other checks of a commit, so that `checks-green` can judge them. It holds a runner while
it waits, and the free plan has a fixed number of them. When many pull requests open at once, the other checks wait for a runner that
GEL holds. On 2026-12-23 at 14:07 UTC, 17 jobs ran and at least 127 were queued; 7 of the 17 were `GEL guards`.

In 133 recent runs of 12 repositories, the job spent 361 minutes waiting. That was 9 of every 10 minutes it ran.

## Decision

- GEL stops waiting once a GitHub Actions job of the commit has been queued for 60 seconds. It judges the checks that are there and
  names the pending ones, as it already did after 6 minutes.
- A job that runs is still waited for, up to 6 minutes. So is a check of another app, which needs no runner of ours.
- A repository with `checks_green.allow_pending: false` blocks on pending checks, so it waits as before.

Replayed on the same 133 runs, the waiting falls from 361 to 68 minutes.

## Alternatives

- No waiting at all: where `GEL guards` is the only required check, a pull request with GitHub's auto-merge on could then merge before
  a failing test reports, on a quiet day too.
- Run GEL again when the others finish: a trigger in every repository, and a second job for each pull request.
- A shorter limit: it cuts off jobs that run, and still holds a runner in a full queue.

## Consequences

- In a full queue GEL more often passes with a warning before the other checks report. In 6 of the 133 runs, a check failed that GEL
  would not have waited for. That check is red by itself, and the merge job merges only when every check is green (ADR 0006).
- GitHub's own auto-merge looks at required checks alone. A repository that uses it has to require its tests, not only GEL.
- Repositories get this with their next GEL pin bump.
