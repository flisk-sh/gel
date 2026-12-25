# 0052. The merge job is watched from outside and started again

Date: 2026-12-25. Status: accepted. The first part of ADR 0053.

## Context

On 2026-12-24 (UTC) green pull requests waited, and each time a person or a session found out by looking:

- A merge run held gel's other pull requests for one that had already merged (ADR 0051, #647).
- For hours no beat of the heartbeat started a merge run, because runs for gel alone counted as merge runs (ADR 0031, #648).
- The merge run started at 23:47 was cancelled in line at 23:50 by one that stayed for gel alone (#652).

Each fault has its own fix. What they share is that the thing that stopped was also the only thing that could have noticed.

## Decision

The second job of `schedule-watchdog.yml` watches the merge job (`scripts/merge-health.mjs`, rules in `lib/merge-health.mjs`). It is not part of
the merge job. Three things start it: the heartbeat, every CI run in gel, and its own schedule. It starts the work again by itself, and tells the
owner only when that did not help.

| What it sees | What it does |
| --- | --- |
| A run holds the only slot for more than 40 minutes (a full run takes about 32) | Cancels it, after 55 minutes by force. The run in line follows; if there is none, it starts one |
| Nothing runs or waits, and the last full run started more than 35 minutes ago | Starts the job. Cancelled runs and runs for gel alone do not count |
| An agent's pull request is ready for more than 30 minutes, and nothing runs or waits | Starts the job |
| No beat waits, and the last one is more than 25 minutes old | Starts the heartbeat |
| A pull request is ready for more than an hour, no run finished well for 90 minutes, or a start or cancel was refused | Opens the issue "GEL merge job is stuck". It closes itself |

"Ready" is what a dry run of the merge job says, so there is no second copy of its rules. The watch merges nothing.
A single call to GitHub that hangs now ends after 3 minutes (`GH_TIMEOUT_MS` in `lib/org-pr.mjs`), so it cannot hold the slot.

The alarm shows in the issue "Needs you: the morning list" (ADR 0034).

## Alternatives

- **A workflow of its own for the watch.** Rejected: one more schedule that GitHub can drop, and ADR 0040 wants fewer jobs.
- **Put the watch in the heartbeat.** Rejected: then nothing watches the heartbeat.
- **Two slots for the merge job.** Rejected in ADR 0051: two runs could bring two of gel's pull requests up to main together.
- **An outside timer, such as a Cloudflare cron.** Rejected in ADR 0031: a second system with a token that can start workflows in GEL.
- **A shorter limit for a hung run.** Rejected: a full run stays 30 minutes and then ends its last pass.

## Consequences

- With the heartbeat and the schedule dead, the next CI run in gel brings the merge job back. If there is none, nothing in GitHub can: that is
  one of the reasons for ADR 0053.
- A hung run costs at most about an hour instead of an evening.
- The watch reads with the workflow's own token, so it sees public repositories only. A pull request that waits in a private one raises no alarm, but
  a merge job that stopped does, and that is the same job.
- Dependabot, autofix and org pull requests raise no alarm for waiting: the merge job takes them a few per run on purpose.
- `GEL_PAUSE` set to `1` stops the watch together with the job.
