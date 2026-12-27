# 0086. A new check reports until somebody asks for more

Date: 2026-12-27. Status: accepted, as step 2 of [ADR 0082](0082-guards-are-split-into-core-and-house.md), part 4.

## Context

Under `"mode": "block"` a guard that `docs/gel.json` does not name blocks. So the pin bump writes `"report"` into the file of every such repository for each new guard
([ADR 0001](0001-new-checks-ship-as-report-guards.md)), and the file of this repository lists 46. Whoever pins GEL by hand, or follows `@v1`, gets the new guard as a block at once.

## Decision

- The card of a check (`check.json`) can say `"level": "report"`. Such a check reports in every repository that does not name it, whatever the mode. `docs/gel.json`, the CI inputs and `"enforce"`
  still raise it.
- Every check added from now on has that line; `gel selftest` fails without it. The pin bump writes nothing for it.
- The 93 guards of today keep their rule: nothing that blocks now stops.
- `gel selftest` also counts the sets against their limits (`LIMITS` in `lib/budget.mjs`) and asks a new check for its reason, `because` on its card: two repositories with the same mistake, or a
  leaked key, open access or lost data.

## Alternatives

- **The same rule for the 93.** Shorter files, and dozens of repositories would stop blocking on guards they rely on without anybody choosing that.
- **Keep writing lines.** Works, but only for repositories GEL bumps itself. A stranger on `@v1` gets a red build from a check they never saw.

## Consequences

- `"mode": "block"` no longer means "everything, also what comes later". Who wants a new check to block names it.
- `docs/gel.json` stops growing. The lines it has can go when a guard's own level is `report`, not before.
