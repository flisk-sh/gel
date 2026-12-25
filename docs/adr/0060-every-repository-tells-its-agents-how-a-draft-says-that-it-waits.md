# 0060. Every repository tells its agents how a draft says that it waits

Date: 2026-12-25. Status: accepted, the owner said yes on 2026-12-25, 16:14 UTC, to go out after midnight UTC, because the deploys of 48
repositories use the daily limit that all Workers share. Continues ADR 0057.

## Context

A draft that waits for the owner says so with one line, `Waits for: the owner, ...`. It works: videos#67 used it an hour after it went live. But an agent only learns of the
line from a wake-up comment, and those are not switched on, or from somebody who passes it on by hand. Without the line a draft that waits is called stalled after three
hours, and a page that is wrong about that is soon not read.

GEL already writes one block in the `AGENTS.md` of every public product repository, between two markers (`lib/batch/principles.mjs`). 48 repositories got it. Agents read
that file before they work.

## Decision

Add one point to that block:

> - A pull request that waits for the owner stays a draft and says for what, on a line of its own in its description: `Waits for: the owner, to say if it goes live`.
>   Without that line it counts as forgotten after three hours ([why](0057-a-draft-that-waits-for-the-owner-is-told-from-a-forgotten-one.md)).

- It goes out with the next batch, as every change to the block does: one pull request for each repository, merged by GEL when it is green.
- Nothing else in `AGENTS.md` is touched. Repositories that people copy, forks and private ones stay out, as today.

## Alternatives

- **A template for pull requests.** Agents that open one through the API don't get it, and every person sees a line meant for agents.
- **A guard that reads the description and asks for the line.** It would have to guess from free text who a draft waits for. ADR 0057 decided against guessing.

## Consequences

- About 48 small pull requests on one evening. They use the shared machines, so the batch carries them together with whatever else is due.
- Agents that work without a repository, or in one without the block, still don't know the line.
- **Measured by:** the drafts on the page that have the line, against those called stalled, one week later.
