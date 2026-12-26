# 0069. A cloud task that misses two runs is a fault

Date: 2026-12-26. Status: accepted. Changes point 5 of [ADR 0040](0040-fewer-jobs-and-none-that-stops-unseen.md).

## Context

The cloud task "Flisk: fix red default branches" last reported on December 25 at 15:20 UTC. It was due at 21:20, 03:20 and 09:20 UTC and reported none of them. The run of 09:20 ended after four seconds:
the owner's weekly Claude limit was used up until 12:00 UTC. The owner opened Flisk Analytics, saw five visitor issues and no fix, and had to ask why.

Nothing had said so. The watch waited for four missed runs, a day, and looked once each morning. Analytics said "next run within 6 hours" all the time.

## Decision

1. **Two missed runs in a row raise the issue** "GEL loop stopped", with an hour for a slow start: 13 hours for a task that runs every 6. One missed run stays silent.
2. **The schedule watchdog looks**, several times an hour, and no longer the morning list. It has the right to write issues already. The issue still shows in the morning list.
3. **The issue names the likely reasons**, the usage limit first: then nobody has to do anything.
4. **`visitor-issues.json` says when the fixer last ran** and if it is late (`fixer`), so that analytics can show it next to the issues.

## Alternatives

- **Run the task at a quieter time.** It does not help: the weekly limit is one for all sessions of the account, and it was used up for hours, not for a moment.
- **Run it more often, so that it catches up sooner.** A run that meets the limit costs nothing, but every other start uses some of the same limit. ADR 0040 took such runs away for that reason. After
  a reset the next run comes within 6 hours.
- **Let GEL start it again.** GEL would need a key to the owner's Claude account.
- **Let a model in GitHub Actions do the work.** It costs money for each run.

## Consequences

- On December 26 the issue would have opened at about 04:20 UTC, and not on December 27.
- While the limit is used up, nothing fixes red branches or visitor issues. This makes it visible and does not prevent it.
- The issue does not tell which reason it was: GitHub cannot see the runs on claude.ai.
