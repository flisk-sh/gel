# 0139. The two fixers run twice a day

Date: 2027-01-02. Status: accepted. Changes point 4 of [ADR 0040](0040-fewer-jobs-and-none-that-stops-unseen.md).

## Context

The owner's weekly Claude limit ran out again and stopped all work for more than a day. The two fixing tasks start eight runs a day,
whether or not there is work, and use the same limit as everything else.

## Decision

"Flisk: unstick our own PRs" and "Flisk: fix red default branches" run every 12 hours instead of every 6. The owner chose this.
`TASKS` in `lib/cloud-tasks.mjs` says so, so that "GEL loop stopped" still means two missed runs. The schedules themselves are set
on claude.ai by the owner.

## Alternatives

- **Keep four runs.** Faster repairs, and more of the limit used by runs that find nothing.
- **Pause them.** A red default branch or a broken site would wait until somebody looked.

## Consequences

- A red default branch, a broken site or a stuck pull request waits up to 12 hours, not 6.
- A task that stops is noticed after about 25 hours, not 13.
- How much of the limit this saves is not measured.
