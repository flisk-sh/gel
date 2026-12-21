# 0012. Endowment is a logged-out visit of the landing page, not an analytics number

Date: 2026-12-21. Status: accepted. Supersedes [0011](0011-endowment-is-its-own-measure.md).

## Context

The first version counted visitors and `owned` events in Flisk Analytics. It needed a key in every repo, waited for a
30-day window, could not count kept things without the product's own store, and two of three sites had too little traffic
to judge. The question to answer first is simpler: on the landing page, before any sign-in, does a visitor get something
of their own, and is it still there when they come back?

## Decision

The `endowment` guard stays its own check, but it reads the result of one real visit: type into the page logged out,
leave, come back, look. `gel endowment` does the visit, a weekly reusable workflow publishes it, and the guard judges it.
No analytics, no key, no thresholds and no grade.

What a visitor gets depends on the product, so a repo can also, or instead, count it in its own unit: `count` is a link
or a command that answers `{"made": N, "kept": M}`, published next to the visit. Nothing made is a finding.

## Consequences

- It works on the first day and on a site with no traffic.
- The visit says nothing about how many visitors use it. A `count` does, where the product has the number. Anything after sign-in can come later.
- MCP calls cannot be counted until an MCP server records them; none does today.
- A visit sends one real message to the site each week.
- A page that keeps things only on its server, without showing them on the next visit, reads as keeping nothing.
