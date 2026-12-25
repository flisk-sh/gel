# 0064. What visitors ran into goes on the fix list

Date: 2026-12-25. Status: accepted. The owner asked that GEL fixes what visitors run into.

## Context

Flisk Analytics now names problems that visitors had, for example a button that opens the page the person is already on
([analytics ADR 0012](https://github.com/flisk-sh/analytics/blob/main/docs/adr/0012-issues-are-shown-first-and-go-to-gel.md)). No check is red for them and Traces has no
error, so nobody fixed them unless the owner looked. GEL already has the road for this: the hourly `Red default branches` job writes a list,
a cloud task opens the fix in the right repository, and the merge job merges it (ADR 0026, ADR 0044).

## Decision

`scripts/red-defaults.mjs --visitors` reads `https://analytics.flisk.si/api/issues` and adds a line for each issue, at most 3 for a repository.

- Only three kinds: something failed, a button leads nowhere, a button was pressed again and again. Two people, or three times.
- An issue last seen before the newest commit on the default branch is left out, because it may be fixed. The next visitor who meets it brings it
  back.
- The line says to check the live site first and to change nothing when it works there.
- The list is public and has nothing about a visitor. Each field has to match a fixed shape and the sentence is written in GEL, so pressing buttons
  cannot put words in front of an agent.
- When analytics does not answer, the other lists go out as before. `GEL_PAUSE` stops all of it.

## Alternatives

- **A watch of its own**, as for sites and traces. Rejected: one read an hour with no state needs no new workflow.
- **An issue on GitHub for each.** Rejected: ADR 0044 gives the reasons.
- **A signed token, as for Traces.** Not needed for facts that are public.

## Consequences

- Somebody can press a button three times and cause a look at it. The cost is one check by the fixer.
- In a repository that changes many times a day an issue is often left out until it happens again.
- A site with a new name needs a row in `REPO_OF` when its repository is called something else.
