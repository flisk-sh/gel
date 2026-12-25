# 0051. The next green pull request takes its turn in the same run

Date: 2026-12-24. Status: accepted. Changes point 1 of the decision in ADR 0015 for gel's own pull requests.

## Context

Green pull requests in gel waited long for the merge job. Measured on 2026-12-24 (UTC):

- **A turn that never ended.** ADR 0040 tests one gel pull request at a time on today's main. The run remembered which one until it
  ended. #643 merged at 22:54, and every pass until 23:11 still held #645 and #646 for it (run 51680131089).
- **A pass that came too early.** The run after a GEL dogfood run made one pass, one to two minutes after the push. An agent's pull
  request waits 10 minutes after its last push, so that pass could not merge the pull request that started it.
- **A schedule that rarely fires.** `*/15` should give 96 runs a day. GitHub started 3 to 5.

## Decision

1. The turn ends when that pull request is merged, closed or refused. The next one is then updated in the same run, and a run stays
   for one that waits for its turn.
2. The run after a dogfood run stays up to 15 minutes, but only for pull requests in gel (`--wait-for gel`).
3. Only one run can wait in line, and a newer one cancels it. On 2026-12-24 from 19:00 to 23:57, 13 full runs started by hand or by
   the heartbeat ended as cancelled, and the other repositories waited. A run after a dogfood run that pushed out a full run now takes
   its place: it stays for every repository, up to 30 minutes (`pushedOutFull` in `lib/merge-green.mjs`).

Every rule about what may merge stays: the 10 minutes, all checks, today's main, one at a time.

## Alternatives

- **Shorten the 10 minutes.** Rejected: checks register one by one after a push, and it is a safety rule.
- **Let that run stay for every repository.** Rejected: that is what ADR 0015 stopped, 616 minutes in a week.
- **A second concurrency group for the runs after a dogfood run.** Rejected: two merge runs at once could test two gel pull requests
  side by side, and each would count the Dependabot limits for itself.
- **A merge queue.** Still the next step if this is too slow (ADR 0040).

## Consequences

- One after another, each pull request in gel still takes about 11 to 13 minutes: its checks and the 10 minutes run again after an update.
- The job uses more minutes in gel, a public repository. The concurrency group still allows one waiting run at a time.
- Other repositories still depend on the schedule, a manual run or activity in gel.
