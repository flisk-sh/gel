# 0112. A major change waits for the owner

Date: 2026-12-28. Status: accepted, as the second half of step 6 of [ADR 0102](0102-a-level-is-earned-and-a-mistake-seen-twice-becomes-a-rule.md). The owner asked for all of its steps, with the recommended choice "major changes wait for the owner".

## Context

[ADR 0108](0108-gel-reads-the-size-of-a-change-from-its-diff.md) reads patch, minor or major from the diff and only says it. The merge job takes every green pull request of an agent after ten minutes, so a change to the sign-in goes live like a corrected word. Of the last 379 changes 5 were major, and each of the five was one: two sign-ins to an AI, the shared sign-in, a page that went, a table that was dropped.

## Decision

- `gel run` leaves its size as a note on its check. The merge job reads the note of the commit it is about to merge.
- **Major:** the job doesn't merge. It puts the labels `hold` and `major` on the pull request, so it is on the [morning list](0034-what-waits-for-the-owner-is-one-issue.md) under "Your decision".
- **Taking `hold` off is the yes.** With `major` still there the job doesn't ask again, and merges when the checks are green.
- **Patch and minor** merge as before.
- GEL's own and Dependabot's pull requests keep the rules they have.

## Alternatives

- **A red check.** Then a change that is fine looks broken, and other jobs start to repair it.
- **An approving review.** GitHub lets nobody approve their own pull request, and the agents work in the owner's name.
- **An agent that tries major changes.** Quicker, but sign-in and money are the owner's.

## Consequences

- About one change in 76 waits. When the morning list gets long, the list of what is major is too wide.
- An agent with the owner's access could take the label off. It is a rule for agents, not a lock. GitHub shows who did it.
- A repository gets this with its next update of the GEL version. Until then its check has no note, and nothing waits there.
- More commits after the yes are not asked about again.
- For minor changes nothing proves yet that somebody opened them on a phone. That needs pictures of the preview and is not in this change.
