# Config gaps are fixed by rule, in the existing autofix loop

Date: 2026-12-23. Status: proposed; the fixers run under it. The numbers (monthly, 60 minutes, 20 folders) are the author's
proposal from what was measured, not a decision of the owner. Was 0023 for a few hours, a number another ADR also took.

## Context

On 2026-12-23 the newest GEL run of 118 org repos showed three guards that report one missing setting and had no fixer:
`dependabot-config` (81 repos), `wrangler-observability` (34) and `workflow-timeouts` (32).

## Decision

- Each becomes a fixer in `lib/fixers.mjs`, run by `gel fix` and `scripts/autofix.mjs`: same proof, same pull requests, same
  merge rules. No second system and no model. One fixer per pull request.
- A fixer writes only a setting that is absent. A value a person wrote, `false` included, is never changed. A second run changes
  nothing. A shape the fixer does not know is listed as unresolved, never guessed.
- `dependabot-config`: each new entry is monthly, one grouped pull request at a time, without majors, in the folders that hold a
  lockfile. More than 20 folders is a person's choice. The GEL pins are ignored: `scripts/bump-pins.mjs` moves them.
- `workflow-timeouts`: 60 minutes. The longest job among the affected workflows took 21 minutes (the 3 longest of each workflow's
  last 20 finished runs). The result must read as the same workflow plus that key. A self-hosted runner, or a step limit of an
  hour or more, is left for a person.
- `gel fix` runs `git add -N` on what a fixer wrote before it scores the result: guards list tracked files, so a fixer that
  creates the very file its guard looks for scored "not better".
- A fixer merges its own pull requests only once its tests pass and a dry run on copies of the real repos has been read. For
  these two: 78 of 80 and 32 of 32 repos improved, no other guard rose, and a second run changed nothing.
- A nightly report counts findings, fixes, merges, closes and reverts per fixer.
- Another fixer of this kind follows this ADR and records its own values. Work that changes policy or adds a new kind of job (a
  helper for contributors' pull requests, the `pull_request_target` policy, releases for other repos) gets its own ADR first.

## Alternatives

- Weekly Dependabot entries, as most repos have: four times the CI runs across 80 repos. Alerts have their own job (ADR 0013).
- Read each job's run history every night and skip a job over 30 minutes or without runs: many API calls, a result that depends on
  the day, and no use on a pull request. It was measured once instead.
- A separate job per guard, a model that writes the config (not repeatable, ADR 0002), or one pull request with all three fixes
  (a red check would not say which one broke).

## Consequences

- A narrow exception to ADR 0002: a limit or a new Dependabot entry changes what happens, a little. A pull request's checks do not
  run scheduled or deploy jobs, so a job there that needs more than an hour is cut off, and its number has to be raised.
- Repos that never had Dependabot start to get its pull requests, at most one open per entry, and they use CI minutes.
- Reverting the one commit undoes a fix. The loop would offer it again: turn the guard off in `docs/gel.json` to say no.
