# 0045. One weekly task does the upkeep no rule can

Date: 2026-12-24. Status: accepted. Changes point 4 of [ADR 0040](0040-fewer-jobs-and-none-that-stops-unseen.md): three cloud tasks
instead of two.

## Context

The owner asked for the setup that [Boris Cherny describes](https://x.com/bcherny/status/2135821781680509089). Point 5 is routines:
Claude deletes dead code, fixes flaky tests, speeds up CI, cuts bundle size and keeps documents true, every week.

GEL's rules do the mechanical part of upkeep: pins, lockfiles, CI cuts, scanner alerts. The two cloud tasks repair what is red.
Nothing works on what is green and slowly gets worse, because that needs judgement.

ADR 0040 went from fourteen cloud tasks to two the day before, because hourly runs used the owner's Claude limit with or without work.

## Decision

1. **One cloud task, "Flisk: weekly upkeep", every Monday, one theme a week.** The ISO week number modulo 6 picks it: 0 dead code,
   1 flaky tests, 2 slow CI, 3 page weight, 4 documents that are no longer true, 5 crashes.
2. **It measures first** and takes the repositories where the theme costs the most. Every pull request states the number before and after.
3. **At most 4 pull requests a run, 2 a repository.** The merge job lands them, as for every `claude/*` pull request.
4. **It reports that it runs** on the `cloud-tasks` branch, as `weekly-upkeep`, so an issue is raised when it stops.

## Alternatives

- **A task per theme, all weekly.** This is closest to the post, and it is six runs a week. Go there for a theme whose pull requests
  prove worth it.
- **A GEL rule per theme.** A rule can find an unused export. It cannot tell whether a document is still true.
- **Only when asked.** That is how it was, and nobody asked.

## Consequences

- Each theme comes back every six weeks, so upkeep is slow on purpose.
- With "four missed runs", a stopped weekly task is noticed after four weeks.
- "Inlining shipped experiments" from the post is left out until a repository has experiments to inline.
