# 0123. An open review comment holds a merge

Date: 2026-12-28. Status: accepted. The owner's rule is older: no merge while a review comment is not resolved. On 28 December the owner saw it broken and wrote "Fix all and merge".

## Context

The merge job looked at a review that requests changes, and not at single comments. Of 723 pull requests merged since 24 December in 12 repositories, 5 went in with an open comment (6 comments, all by a review bot). Four of the six were right, and the mistakes were live for days. [ADR 0085](0085-a-value-that-several-repositories-share-is-checked-against-one-list.md) already named this as the best next step.

## Decision

- Before a merge the job reads the review comments. While one is not resolved it doesn't merge, and its log says how many. It reads them before a pull request takes the turn to be tested on today's main, and for a fork again right before the merge.
- The other GEL jobs that merge ask the same: the autofix job, the alert fixer and the safe-deploy rollout (`readOpen` in `lib/reviews.mjs`).
- A revert doesn't wait. `trace-watch` and `mcp-verify` open one because the live site just broke, and it brings back what was already reviewed.
- Every comment counts, also from a bot or a stranger: the bots found the four mistakes.
- When the comments can't be read, or there are more than 100, it doesn't merge.
- This also holds for pull requests of GEL, of Dependabot and from forks.

## Alternatives

- **GitHub's own rule, "require conversation resolution".** It stops a merge by hand too, which this doesn't. It changes the settings of every repository, so it needs its own yes from the owner.
- **Only comments by team members.** Then all six would have been missed.

## Consequences

- Whoever opened a pull request answers each comment and resolves it, or it stays open.
- A stranger can hold a pull request in a public repository with a comment. Resolving it takes one click.
- One more request to GitHub for each merge, none for a pull request that isn't ready.
