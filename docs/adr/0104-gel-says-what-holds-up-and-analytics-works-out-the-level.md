# 0104. GEL says what holds up, and Analytics works out the level

Date: 2026-12-28. Status: accepted, as step 1 of [ADR 0102](0102-a-level-is-earned-and-a-mistake-seen-twice-becomes-a-rule.md). The owner asked for all of its steps.

## Context

A level needs two things: whether people use a product, and whether it holds up. Visitor numbers are private, and so are the levels until the owner publishes them. This repository is public, and so are its run logs.

## Decision

- **GEL publishes the public half.** Every 6 hours the `Site watch` writes `site-health.json` to the `site-watch` branch: for each live site its repository, whether it holds up and why not, when it last did, and what its front page lacks ([ADR 0101](0101-what-a-search-engine-misses-goes-on-the-fix-list.md), [ADR 0103](0103-what-the-best-sites-have-goes-on-the-fix-list.md)).
- **It holds up** when the live site has no fault, the default branch is green, and at most 10% of the commits in 30 days had a red run. The last two come from [Cilytics](https://cilytics.flisk.si/data.json). What was not measured is `null`, not good.
- **Flisk Analytics adds the visitors** and shows the level on a page behind the owner's sign-in. Nothing about visitors comes back here.
- **"A level falls after two weeks"** needs no store of its own: the file keeps the last day each product held up, and Analytics can count the visitors of two weeks ago again.

## Alternatives

- **Work it out here and keep it secret.** One log line would publish the numbers.
- **Analytics reads Cilytics itself.** That file is over 2 MB, too much for a page of a free Worker, and the faults of the live sites are known only here.

## Consequences

- When Cilytics does not answer, the file of the run before stays. Its `at` says how old it is.
- "No finding that blocks is open", also in ADR 0102, is left out: no check blocks on an open finding today, so it would say nothing.
