# 0089. A guard's name stands for its checks

Date: 2026-12-27. Status: accepted, as step 6 of [ADR 0082](0082-guards-are-split-into-core-and-house.md), part 3. It replaces the rule of [ADR 0001](0001-new-checks-ship-as-report-guards.md) that a stricter
check is a new guard.

## Context

ADR 0082 groups the checks into guards. The names in `docs/gel.json`, the CI inputs, run records, fixers and Cilytics are the names of checks, and hundreds of repositories write them.

## Decision

- **Nothing is renamed.** A check keeps its name everywhere. A guard is a second, shorter way to name several of them.
- A guard's name works in `"guards"`, `"enforce"` and the `block`, `report`, `off` and `config` inputs. A check named next to it wins.
- **A new check is safe under a guard that blocks.** A check whose card says `"level": "report"` is not turned to `block` by its guard's name. It has to be named. That keeps what ADR 0001 protects.
- So a stricter check is a new check in the same guard, with `"level": "report"`, not a new guard.

## Alternatives

- **One level per guard, checks without names.** Fewer words in a file, and every repository, fixer and record would have to be rewritten. A stricter check would again turn builds red.
- **Block the new checks with their guard.** Then a pin bump changes what stops a merge in a repository that did nothing.

## Consequences

- `"guards": {"workflow-safety": "block"}` is one line for seven checks.
- `"api": "block"` blocks `api-contract` and none of the seven newer API checks until each is named.
- The table on a pull request still lists checks, because findings, fixers and records are per check.
