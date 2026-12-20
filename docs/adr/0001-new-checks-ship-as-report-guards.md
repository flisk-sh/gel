# New checks ship as report-only guards

## Context

Many repos block on GEL, and the pin bump moves them to new GEL commits on its own. Making an existing blocking guard stricter turns their next pull request red for code they did not change.

## Decision

A stricter check is a new guard, not a wider old one. The pin bump lists a guard that is new to a `"mode": "block"` repo as `"report"` (`lib/bump-pin.mjs`).

## Alternatives

Widen the old guard (red pull requests across the org); widen it and write a baseline into every repo (a frozen list per repo that someone has to maintain).

## Consequences

There are more guards with narrow names, such as `js-regex-backtracking` next to `sonar-patterns`. A guard added to `DEFAULT_BLOCK` is the exception: it blocks at once in repos that set no `mode`, so it needs a near-zero false block rate.
