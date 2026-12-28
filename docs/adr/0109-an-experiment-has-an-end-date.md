# 0109. An experiment has an end date

Date: 2026-12-28. Status: accepted, as step 7 of [ADR 0102](0102-a-level-is-earned-and-a-mistake-seen-twice-becomes-a-rule.md). The owner asked for all of its steps.

## Context

A product that few people use stays an experiment for ever, because nothing asks about it. On 2026-12-27, 24 repositories called themselves experimental, and none had an end date.

## Decision

- Every live site has a last day of its try, `ends`, in `site-health.json`: 60 days after the watch first wrote one, so 2027-02-26 for the sites of today.
- `"ends": "2027-02-20"` in `docs/gel.json` sets another day. A day further away than 60 days is not taken, so a try can be made longer, but only on purpose and again each time.
- The date is written for every site and counts only for an experiment. Which products are experiments is known in Flisk Analytics alone ([ADR 0104](0104-gel-says-what-holds-up-and-analytics-works-out-the-level.md)): its page `/levels` shows the date, and after it asks the owner "keep it or retire it?".
- **GEL retires nothing.** Taking a product down is the owner's decision.

## Alternatives

- **Ask every repository to write a date.** About 60 pull requests, and a date that somebody typed to make a check green.
- **An issue on the day.** The issue would say in public that a product has few visitors.
- **Count from the day the repository was made.** Most would be over at once, and nobody was told.

## Consequences

- About 40 questions come on one day at the end of February, unless products become silver first.
- If the `site-watch` branch is lost, the 60 days start again.
