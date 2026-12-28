# 0115. Product-market fit asks who comes back

Date: 2026-12-28. Status: accepted. Changes one stage of [ADR 0114](0114-every-product-chases-its-next-stage.md).

## Context

The last product stage got the name investors use for it: product-market fit. They read it as "people come back". The stage asked for 25 people in each of 4 weeks and somebody who finished what they came for. A product with new
people every week, none of whom returns, would have passed.

## Decision

**Product-market fit also asks that 20% of the people come back**, a week or more after their first visit, counted in four weeks. It is `returning: 20` in [`lib/stages.mjs`](../../lib/stages.mjs), and
Flisk Analytics counts it ([its ADR 0027](https://github.com/flisk-sh/analytics/blob/main/docs/adr/0027-product-market-fit-asks-who-comes-back.md)).

20% is the number in [a public example of exit criteria](https://statsig.com/blog/measure-product-success-for-different-stages). It is a start, not a law: when we know how our own products behave, change it in that one file.

## Alternatives

- **Another name for the stage.** It would be true at once, and nobody outside Flisk would know what it means.
- **Ask 40% of the people if they would miss it.** A known test for product-market fit. It needs a survey on every site and enough answers.
- **500 people who come back, as in the same example.** Out of reach for a small tool that does its job, so it would say nothing for years.

## Consequences

- The share is too low until about January 25, 2027, because Analytics can recognise a returning visit only since December 23. So a product can reach the stage too late, never too early.
- Some products are used once and well, such as a certificate check. They may stay in traction for good. That is a true answer, not a fault.
