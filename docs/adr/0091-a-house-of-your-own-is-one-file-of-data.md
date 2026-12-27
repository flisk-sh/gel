# 0091. A house of your own is one file of data

Date: 2026-12-27. Status: accepted, as step 8 of [ADR 0082](0082-guards-are-split-into-core-and-house.md), part 1.

## Context

A house in `house/<name>/` is code that comes with GEL. Somebody else needs rules of their own without their code running in the check that judges them.

## Decision

- `docs/house.json` in the repository: `rules` (`exists`, or `files` with `must` or `mustNot`), `settings` (values, as in `house.json`) and `block` (check or guard names).
- The text of a rule is plain text, not a pattern, so no rule can take for ever to run.
- A pull request is judged by the file on its base branch. A file that is new there judges the change that brings it.
- It only adds. It blocks more and sets values; `mode`, levels and `ignore` stay in `docs/gel.json`. It comes on top of a house of GEL, such as `flisk`.
- A part that is wrong is left out and reported by `house-rules`. It never stops the run: a broken file on the base branch would otherwise stop the pull request that repairs it.
- A change to the file is lane C.
- `house-rules` is for a new kind of project, `own-house`: a repository with the file.

## Alternatives

- **One repository for a whole organisation.** One place to change, and a network call and a token on every run. It can come later, with the same file.
- **Patterns, or code.** More can be said, and GEL would run what the repository it judges gives it.

## Consequences

- An organisation with many repositories copies the file into each.
- Core has 91 of its 100 checks.
