# 0114. Every product chases its next level

Date: 2026-12-28. Status: accepted. The owner asked for it. Changes the levels of [ADR 0102](0102-a-level-is-earned-and-a-mistake-seen-twice-becomes-a-rule.md) and builds on [ADR 0104](0104-gel-says-what-holds-up-and-analytics-works-out-the-level.md).

## Context

The owner uses one chart of all products: people on one axis, days with a visitor on the other, the colour is the level. Three things were wrong with it.

- **It was drawn from a list typed by hand.** Whoever wanted it again had to collect the numbers and guess the lines again.
- **Two of its colours were no levels.** "Under 5 people" and "near gold" were only on the picture. A product with no visitor and one with nine were both an experiment, and "keep trying" is not the same advice for both.
- **A level said where a product is, not what to do.** Nobody who changes a product saw what it still lacks.

## Decision

### 1. Five rungs, and each one chases the next

![Hypothesis, experiment, silver, gold candidate, gold](0114-ladder.svg)

| Rung | Means | Asks for, on top of the rungs before |
| --- | --- | --- |
| **Hypothesis** | We think people need it. Almost nobody has tried it yet | nothing |
| **Experiment** | A few people try it. We learn if it helps them | 5 people in 30 days |
| **Silver** | It works, and some people use it | 10 people in 30 days, on 8 different days, and it holds up |
| **Gold candidate** | People use it every week | 25 people in each of 4 weeks |
| **Gold** | They also finish what they came for | somebody finished in each of those 4 weeks |

- The names say how much is proven, as in research: a hypothesis is not bad, it is untested. A product whose visitors nobody counts is a hypothesis too.
- "It holds up", the fall after two weeks and the last day of a try stay as they are (ADR 0102, 0104, 0109). Hypothesis and experiment both have a last day.
- **One product, one next thing.** The page and the data name the next rung and what is missing for that one only.

### 2. The lines are written once

[`lib/ladder.mjs`](../../lib/ladder.mjs) has the rungs, their names and their numbers. `Site watch` puts them into [`site-health.json`](https://github.com/flisk-sh/gel/blob/site-watch/site-health.json) every 6 hours, as `ladder`, and beside each site as `chase` what GEL can see is in its way. Flisk Analytics reads both. To move a line, change that one file.

### 3. The chart is drawn from data

| File | Has | Who sees it |
| --- | --- | --- |
| `site-health.json`, here | the ladder, whether each product holds up, what it lacks | everybody |
| `GET /api/levels` of Flisk Analytics | the same, and people, days, weeks and the rung: every point of the chart | the owner, signed in or with their key |

The chart on `analytics.flisk.si/levels` has no other source than that answer. So nobody draws it by hand, and two people who look see the same picture.

### 4. The check `chase-next`

- **On every pull request** of a repository with a live site it says what is still in the way: "maps.flisk.si chases its next level. Still in the way: …". It only reports.
- **On the list of the cloud fixer**, after everything that is broken, stands each site that counts visitors and doesn't say when somebody is finished ([ADR 0110](0110-a-product-says-when-somebody-is-finished.md)). Without that no product becomes gold. What the front page lacks is on that list already ([ADR 0103](0103-what-the-best-sites-have-goes-on-the-fix-list.md)).

The check does not say "you need 7 more people". GEL is public, and so are the logs of its runs.

## Alternatives

- **The whole chart as a file in this repository.** One file fewer to ask for, and everybody could read how many people use each product. That is the owner's to open, and it can't be closed again.
- **Technology readiness levels, 1 to 9.** They come from science and count how ready the technology is, not if people use it.
- **Proof of concept, beta, production.** Teams type these in when they feel ready. A rung is counted.
- **A score.** It hides which thing is missing.

## Consequences

- A product that was an experiment with fewer than 5 people is called a hypothesis now. Nothing else changes for it.
- `near gold` on the page becomes the rung gold candidate.
- A product can lack something for two rungs at once. It hears of the second when it gets there; the fix list already works on both.
