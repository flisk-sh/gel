# Approved contributor pull requests merge by themselves

Status: accepted, 2026-12-23. The owner left the decision to the agent that wrote this.

## Context

The merge job (ADR 0006) skips forks. A contributor pull request that was green and approved waited for a manual click, and many went into conflict while waiting: on 2026-12-23 about a dozen were green and about 43 in conflict.

## Decision

Approved contributor pull requests merge and deploy with no further click, **and only a named approver's approval counts**: `odykyi` and `AK-Lmn` (`CONTRIBUTOR_APPROVERS`). Both can already merge these pull requests by hand, so naming them lets nobody ship who could not before. Write access alone is not enough: `flisk-sh/reviewers` gives it to outside contributors who open pull requests themselves. A name is added by a pull request to the list.

`scripts/merge-green.mjs` also merges a pull request from a fork, as a merge commit, when all of this holds (`lib/merge-contributor.mjs`):

- a named approver with write or admin access, not the author, approved **the head commit**, and no later base change came after that approval;
- nobody's standing review requests changes;
- every check run and status on the head passed, the base branch requires at least one check and every required one reported, GitHub does not call it blocked or behind, a test or build check passed within a week, and no workflow run awaits approval;
- nothing under `.github/` changes (renames out of it count), and every changed file could be listed;
- it is not a draft, not labelled `hold`, goes into the default branch, and the default branch is not failing;
- the repository is not `gel`, `.github`, `secrets` or `ship`, and its required checks can be read (so no private repository on the free plan).

A repository whose rulesets require no check gets none merged until they do. Everything is read a second time just before the merge. At most one per repository and three per run. `GEL_CONTRIBUTORS_PAUSE=1` stops this part; `GEL_PAUSE=1` stops the job.

## Alternatives

Anyone with write access (contributors could ship each other's code); no automatic merge (the queue keeps going into conflict); Auto-merge or required reviews per repository (an admin bypasses them, ADR 0006, and a stale approval stays valid); updating the branch first, as for the backlog (moves the head, so the approval no longer covers what merges); squash (rewrites the contributor's commits).

## Consequences

For a named approver, approving now means shipping: outside code reaches production with one review and no second click. The job cannot tell a person from an agent that reviews under that person's account, and both accounts are used with agents, so a contributor who can talk such an agent into approving gets their code shipped. An agent that must not ship reviews with a comment, not an approval. The `.github/` rule does not cover other files that run in CI or at deploy time (`package.json` scripts, lock files, build and Wrangler config): the approver has to read them. A green check may have judged a base up to a week old. The cloud task "Flisk: review and merge contributor PRs" keeps its own rules and is not changed here.
