# A heartbeat starts the merge job

Date: 2026-12-23. Status: accepted.

## Context

The merge job runs on a `*/15` schedule, after each GEL dogfood run, and when dispatched. The schedule watchdog starts overdue
jobs, but it too is started by a schedule or a CI run. On 2026-12-23, with `flisk-sh/gel` quiet, GitHub ran none of these between
16:49 and 18:36 UTC, and green pull requests across the organisation waited.

## Decision

`heartbeat.yml` is a chain of runs. The `heartbeat` environment holds each run for 15 minutes, on no runner. The run starts the
merge job if the last full one is 15 minutes old (a run after a dogfood run or a cancelled one does not count), starts the schedule watchdog, and starts the next beat. `GITHUB_TOKEN` may dispatch
workflows, so it needs no new credential. An hourly schedule restarts a broken chain.

The environment is a repository setting: `gh api -X PUT repos/flisk-sh/gel/environments/heartbeat -F wait_timer=15`. A run that
was not held starts no next beat, so a missing environment cannot make a loop.

## Alternatives

- A job that sleeps between runs: it holds one of the free plan's runners all day.
- A Cloudflare cron or a cloud task: a second system with a token that can start workflows in GEL.
- A shorter cron: GitHub delays it the same way.

## Consequences

- About 96 short runs a day, and as many merge runs when nothing else started one. `gel` is public, so they are not billed (ADR 0015).
- The environment records a deployment for each beat.
- `GEL_PAUSE=1` stops the chain; the hourly schedule starts it again after.

## Changed on 2026-12-24: only a full run counts

A beat looked at the newest merge run, whatever had started it. A dogfood run starts one too, and that one stays for gel's own pull
requests alone ([ADR 0051](0051-the-next-green-pull-request-takes-its-turn-in-the-same-run.md)). So on a busy day in gel no beat
started a merge run: on 2026-12-24 none did between 19:37 and 23:15 UTC (some of those beats came after a manual run), and a green pull request elsewhere had only single passes. One of them
(flisk-sh/platform#52) was seen at 23:14 and at 23:20, both times just before its 10 minutes were over, and then nothing was due to look again.

Now a beat counts only runs that serve every repository, from the schedule or a dispatch, and not one that was cancelled while it
waited. A dispatch for some repositories (`only`) or a dry run looks the same in GitHub's list, so it still counts.
