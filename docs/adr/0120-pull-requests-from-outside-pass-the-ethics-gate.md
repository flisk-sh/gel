# 0120. Pull requests from outside pass the ethics gate

Date: 2026-12-28. Status: accepted, as step 2 of [connectors ADR 0174](https://github.com/flisk-sh/connectors/blob/main/docs/adr/0174-an-ethics-gate-for-everything-that-comes-in.md), which the owner accepted that day.

## Context

GEL checks the code of a pull request from outside. Nothing asks whether we trust who it is from, or whether the change is good for us at all, so green checks look like a yes. Most of what comes in is a product that its own maker wants on one of our lists.

## Decision

- **The gate gives one of three answers.** `trusted`: the author's GitHub account is on the list in flisk-sh/connectors (`ethics/rules.json`). `blocked`: the author, or a place it links to, was blocked by a person. `unknown`: everything else.
- **Signs never block.** They only say what a person should look at first: it adds something of its own author, it takes out things that its description does not name, the same title went to several repositories, or it links to places nobody has looked at (`lib/ethics-gate.mjs`).
- **For the first week it only reports.** The [morning list](0034-what-waits-for-the-owner-is-one-issue.md) says the answer for each open pull request from outside. Nothing is held, labelled or closed.
- **The list on that page has no signs.** It is public, and the authors can read it. `node scripts/needs-you.mjs --why` prints them at a terminal and never in a workflow.
- **After that week,** `unknown` gets the label `hold`, and `blocked` is closed with one polite line and no reason. That is a pull request of its own, after the owner has seen the week.
- **The check is a shared file,** `templates/shared/ethics/ethics.js` ([ADR 0014](0014-shared-files-have-one-source-in-gel.md)), so our sites and GEL give the same answer. The list stays in flisk-sh/connectors, and only the owner merges a change to it.

## Alternatives

- **A check on each pull request.** It would be red or green in public, and GitHub holds the workflows of a first-time contributor until somebody lets them run.
- **A model that reads the pull request.** Its text is written by a stranger who wants a yes.
- **Block on a sign.** The owner of a good product also sends it in themselves.

## Consequences

- Two more calls to GitHub each morning for every open pull request from outside.
- When the list cannot be read, nobody is trusted. The page still appears.
- "Something of its own author" compares names, so it misses an account with another name than its product.
- `trusted` merges nothing. The rules of [ADR 0032](0032-approved-contributor-pull-requests-merge-by-themselves.md) stay as they are.
