# 0128. One thing has one word, and GEL finds the second one

Date: 2026-12-29. Status: accepted. Kate asked for it.

## Context

Flisk has about 120 public repositories, and agents write in all of them. Each picks its own word for the same thing, such as team, organization or tenant. The words are now decided in one [shared glossary](https://github.com/flisk-sh/.github/pull/135). Something has to notice when a repository uses two of them.

A search for the avoided words does not work. In the public repositories "organization" is mostly GitHub's, "workspace" is npm's and "company" is just a company.

## Decision

- **`mixed-words` looks for a pair, not for a word.** `teamId` beside `orgId`, "Create team" beside "Create organization": the same name twice, once with each word. The style has to be the same too, because `org_id` beside `teamId` is mostly somebody else's API.
- **The words come from glossaries only.** The format is the one this repository's `GLOSSARY.md` had: `**Team**:`, then `_Avoid_:`, and now `_Except_:` for phrases that stay allowed. A new group of words is a line there, never code here.
- **The shared glossary is read at its address**, as `"glossary"` in the house, by `bin/gel-ctx.mjs`. So there is no copy that can fall behind. It wins over a repository's own, which only adds words and exceptions. If it can't be read, the log says so and the repository's own words are still checked.
- **An avoided word in backticks needs no pair**, because somebody wrote down that exact code. `org_` is found only as the start of an id.
- **An avoided word with a note in brackets is for people.** It is wrong in one meaning only, and a program can't tell which.
- **It reports.** A repository can say `"block"`. A pull request then fails only for a name it adds, and old names stay a warning. For all of Flisk it blocks after five judged findings, as for every check ([ADR 0111](0111-a-warning-ends-in-block-or-out.md)).
- **`glossary` is a new kind of project**: a repository with the file. An entry of `replay` can carry the `ctx` a check reads.
- The block for agents in each `AGENTS.md` links the shared glossary.

## Alternatives

- **Ban the words.** Hundreds of findings that are not wrong, and nobody reads the report again.
- **Ask a model which words mean the same.** It could find pairs nobody thought of, but it needs a key and gives another answer each time.
- **Built-in groups of words.** Team and organization are two things in many products, GitHub among them. Only the project knows.

## Consequences

- A repository that says only `orgId`, with no `teamId`, is not found.
- Tried on 120 public repositories with the shared glossary, it found nothing about teams. Teams are not built yet, so it is there before the first mix.
- Core has 96 of its 100 checks.
