# 0046. A fixer without a job names the producer that delivers it

Date: 2026-12-24. Status: accepted. Adds to [ADR 0039](0039-what-goes-in-the-batch-and-one-page-that-shows-every-job.md).

## Context

The status page looks for each fixer's own pull requests, on `gel/fix-<name>`. `shared-files` has no job that opens one: the `pin`
producer brings the copies over with the version ([ADR 0014](0014-shared-files-have-one-source-in-gel.md)). So the page showed it as
"delivers nothing" as soon as there was a finding. On 2026-12-24 four repositories had a copy of `trace/trace.js` and a GEL version
from before that source existed. The next version clears that, and nobody has to act, but the line was red.

## Decision

- A fixer in `lib/fixers.mjs` may name the batch producer that clears its findings: `producer: "pin"` on `shared-files`.
- The page then shows its findings as "waits for the batch". It stays red ("delivers nothing") when that producer merged nothing in
  the days the page covers.
- A test fails when a fixer has no job in `autofix.yml`, is no producer and names none.

## Alternatives

- Give `shared-files` a job of its own: a second pull request on the same files would race the version change (ADR 0014).
- Leave it off the page: a finding nothing clears would then be invisible.
- Count the pin's pull requests as its own: the row would show hundreds of merges, nearly all without a shared file in them.

## Consequences

- A red line means something is broken, not that a repository has not had its version yet.
- The page does not know how old a finding is. The pin does not find a renamed copy (ADR 0014), so that finding would wait without
  turning red. The number stays on the page.
