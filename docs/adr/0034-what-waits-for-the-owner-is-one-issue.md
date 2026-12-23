# What waits for the owner is one issue

Date: 2026-12-23. Status: accepted. The time (04:37 UTC) and 15 lines per section are the author's proposal.

## Context

GEL merges what is green and raises an issue for what is stuck. What is left needs a person, and it was spread over about 90
repositories: draft pull requests that wait for a decision, contributors' pull requests that are ready, and alarms. One cause
can open an alarm per repository: on this day 23 open issues were one kind of startup failure.

## Decision

- A daily job rewrites one issue in this repository with three lists: your decision, contributors' pull requests ready for
  review, and GEL alarms grouped by cause. It closes the issue when all three are empty.
- Facts from GitHub only, no model and no ranking beyond the oldest first.
- Public repositories only, because the issue is public.
- It lists. It never merges, approves, comments or labels. Titles are printed as code, so a title cannot mention anybody.
- The issue-closing cloud task skips this issue.

## Alternatives

- Extend `open-prs.md`: that list is work for agents and leaves drafts out on purpose.
- One alarm issue per cause instead of per repository: each alarm closes itself when its own repository is fixed.
- A mail or a chat message: a second system with its own credential.

## Consequences

- Rewriting an issue sends no notification after the first time: the owner opens it.
- "Ready" means what GitHub reports. A fork's workflow that waits for approval is not in it, and the list says so.
