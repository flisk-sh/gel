# 0114. Every product chases its next stage

Date: 2026-12-28. Status: accepted. The owner asked for it. Changes the levels of [ADR 0102](0102-a-level-is-earned-and-a-mistake-seen-twice-becomes-a-rule.md) and builds on [ADR 0104](0104-gel-says-what-holds-up-and-analytics-works-out-the-level.md).

## Context

The owner uses one chart of all products: people on one axis, days with a visitor on the other, the colour is how good it is. Three things were wrong with it.

- **It was drawn from a list typed by hand.** Whoever wanted it again had to collect the numbers and guess the lines again.
- **Two of its colours were no levels.** "Under 5 people" and "near gold" were only on the picture. A product with no visitor and one with nine were both an experiment, and "keep trying" is not the same advice for both.
- **A level said where a product is, not what to do.** Nobody who changes a product saw what it still lacks.

## Decision

### 1. Five product stages, and each one chases the next

![Discovery, validation, introduction, traction, product-market fit](0114-stages.svg)

| Product stage | Was | Means | To enter it, on top of the stages before |
| --- | --- | --- | --- |
| **Discovery** | under 5 people | We look for the people who need it. Almost nobody has tried it yet | nothing |
| **Validation** | experiment | A few people try it. We learn if it helps them | 5 people in 30 days |
| **Introduction** | silver | It works, and some people use it | 10 people in 30 days, on 8 different days, and it holds up |
| **Traction** | near gold | People use it every week | 25 people in each of 4 weeks |
| **Product-market fit** | gold | They also finish what they came for | somebody finished in each of those 4 weeks, and 20% of the people come back |

- **The names are those of product managers**, so investors and new people know them. How far a product is, is its *product stage*, a part of the [*product lifecycle*](https://www.productplan.com/glossary/product-lifecycle); all products together are the *product portfolio*; what has to be true to leave a stage are its [*exit criteria*](https://statsig.com/blog/measure-product-success-for-different-stages). The lifecycle in the glossaries starts at the launch, and a young product needs names for the time before traction. So the first stages come from product discovery, and growth, maturity and decline are left out until a product gets there.
- **Product-market fit is a big word.** Investors expect many people who come back. So it also asks for people who come back ([ADR 0115](0115-product-market-fit-asks-who-comes-back.md)).
- A product whose visitors nobody counts is in discovery.
- "It holds up", the fall after two weeks and the last day of a try stay as they are (ADR 0102, 0104, 0109). Discovery and validation both have a last day.
- **One product, one next thing.** The page and the data name the next stage and what is missing for that one only.

### 2. The lines are written once

[`lib/stages.mjs`](../../lib/stages.mjs) has the stages, their names and their numbers. `Site watch` puts them into [`site-health.json`](https://github.com/flisk-sh/gel/blob/site-watch/site-health.json) every 6 hours, as `stages`, and beside each site as `chase` what GEL can see is in its way. Flisk Analytics reads both. To move a line, change that one file.

### 3. The chart is drawn from data

| File | Has | Who sees it |
| --- | --- | --- |
| `site-health.json`, here | the stages, whether each product holds up, what it lacks | everybody |
| `GET /api/stages` of Flisk Analytics | the same, and people, days, weeks and the stage of each: every point of the chart | the owner, signed in or with their key |

The chart on `analytics.flisk.si/stages` has no other source than that answer. So nobody draws it by hand, and two people who look see the same picture.

### 4. The check `chase-next`

- **On every pull request** of a repository with a live site it says what is still in the way: "maps.flisk.si chases its next stage. Still in the way: …". It only reports.
- **On the list of the cloud fixer**, after everything that is broken, stands each site that counts visitors and doesn't say when somebody is finished ([ADR 0110](0110-a-product-says-when-somebody-is-finished.md)). Without that no product reaches product-market fit. What the front page lacks is on that list already ([ADR 0103](0103-what-the-best-sites-have-goes-on-the-fix-list.md)).

The check does not say "you need 7 more people". GEL is public, and so are the logs of its runs.

## Alternatives

- **The whole chart as a file in this repository.** One file fewer to ask for, and everybody could read how many people use each product. That is the owner's to open, and it can't be closed again.
- **Technology readiness levels, 1 to 9.** They come from science and count how ready the technology is, not if people use it.
- **Proof of concept, beta, production.** Teams type these in when they feel ready. A stage is counted.
- **Hypothesis, experiment, silver, gold candidate, gold.** The first names of this ADR. Clear inside Flisk, and no product manager uses them.
- **A score.** It hides which thing is missing.

## Consequences

- Gold, silver and experiment in the older ADRs are product-market fit, introduction and validation now.
- A product can lack something for two stages at once. It hears of the second when it gets there; the fix list already works on both.
