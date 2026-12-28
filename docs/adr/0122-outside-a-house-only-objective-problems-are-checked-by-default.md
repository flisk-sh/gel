# 0122. Outside a house, only objective problems are checked by default

Date: 2026-12-28. Status: accepted by the owner on 2026-12-28.

## Context

A repository outside Flisk got every check that applied: missing CODEOWNERS, jobs with no timeout, debug prints, a required decision record. These are one team's habits.
The owner said that a tool this opinionated cannot be used by anyone else, and chose "only objective problems" over choosing groups at setup and over running everything in report mode.

## Decision

A new key, `preset`, is `"starter"` or `"all"`. Without it, a repository of a house has `all` and any other has `starter`.
Under `starter` a check runs when a finding of it is a leak, an open door or a broken thing (`STARTER` in `lib/config.mjs`), when the repository names it under `"guards"` or `"enforce"`, in a CI input or in its own house's `"block"`, or when it wrote the settings the check reads.
`gel init` outside a house writes only the mode. `--strict` writes `"preset": "all"`. `gel fix <check>` still looks at a check that is only off because nobody chose it.

## Alternatives

- Ask for groups of checks at setup. No opinions at all, and one more step before anything happens.
- Run everything in report mode. That was the state the owner rejected.

## Consequences

Outside repositories that follow `@v1` run fewer checks after the next release. A run says how many are off and how to turn them on.
Repositories of a house do not change.
