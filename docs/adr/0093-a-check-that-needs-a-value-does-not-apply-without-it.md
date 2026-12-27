# 0093. A check that needs a value does not apply without it

Date: 2026-12-27. Status: accepted as part of [ADR 0085](0085-a-value-that-several-repositories-share-is-checked-against-one-list.md). The numbers 0089 to 0092 are taken by open work on ADR 0082.

## Context

ADR 0085 says that `worker-date` does not apply in a repository with no house: there is no floor to compare with. A card could not say that. A repository with a Worker and no floor read as "pass",
and `settings` with `optIn` would have made the check apply to every repository of a house that sets the floor, also one without a Worker.

## Decision

A card may list `needs`: keys of `docs/gel.json`, set by the repository or by its house. Without every one of them the check does not apply. With them, its kinds still decide.
`worker-date` needs `worker_date_floor`, a new key. The Flisk house sets it to 2026-11-01.

## Alternatives

- Leave it as "pass". It says that a date was compared when none was.
- Let each guard answer "does not apply" itself. The rule about what applies stays in one place, `lib/kinds.mjs`.

## Consequences

Another check that compares with a shared value can use the same field. A repository can set its own floor in `docs/gel.json`, which replaces the house's.
