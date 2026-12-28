# A cause that blocks several pull requests is fixed at its source

Date: 2026-12-23. Status: accepted. The limits (3 pull requests, 60 seconds, 3 issues a week) are the author's proposal.

## Context

GEL repairs findings one repository at a time. Nothing looked at why contributors' pull requests wait. Counted by hand for
flisk-sh/flisk-cli on this day: all 11 conflicting contributor pull requests conflicted in the changelog, and 28 of 61 failed CI
runs failed only on a missing sign-off, lint or a build output that was not committed. Each contributor was told about it one by
one, for weeks. The repair for forks is not possible: GEL does not write to other people's repositories.

## Decision

- A weekly job counts, per public repository, the failed CI steps of the last 14 days and the files that conflict today. Facts
  from GitHub and git only, no model.
- A step counts once per pull request. A step whose job always started after another failed job is a consequence and is left out.
- 3 or more pull requests with one cause are a problem of the repository, not of the people. A conflicting file then gets one
  file per change; a step that takes 60 seconds or less then also runs before the push.
- The job writes a table and, for such a cause, an issue in this repository. At most 3 new issues a week, the largest first. It
  closes an issue when the cause is gone. A step that has not failed for 7 days counts as gone (added 2026-12-28, issue 833: a step
  fixed on 2026-12-24 was still raised on 2026-12-28 for its older failures). The change itself is a normal pull request, made by a person or an agent.
- The CI check always stays. A local hook can be skipped, and commits made on github.com never pass one.

## Alternatives

- Open the pull requests from the job: each repository builds and lints its own way, so a rule cannot write the hook.
- A guard on the pull request that failed: too late, and it tells one more person about a problem they did not cause.
- A comment on each blocked pull request: noise for the contributor, and the next one meets the same problem.

## Consequences

- One run a week reads up to 100 failed runs per repository, so a busy repository is a sample. The table says so.
- The job shares GitHub's hourly API limit with the merge job. It stops when fewer than 2,000 calls would be left, and the table
  names where it stopped. A repository it did not read keeps its open issues.
- A step that fails because `main` was broken counts too. The issue asks for a cause to be found, not for a hook at any price.
- First applied in flisk-sh/flisk-cli: `docs/design/adr-changelog-files.md` and `docs/design/adr-pre-push-checks.md`.
