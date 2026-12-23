# Missing config settings are fixed by rule

## Context

On 2026-12-23 the newest GEL run of 118 org repos showed three guards that report one missing setting and had no fixer:
`dependabot-config` (81 repos), `wrangler-observability` (34) and `workflow-timeouts` (32). ADR 0002 lets a fixer rewrite only
what keeps behaviour. A missing setting has no behaviour to keep, so each fixer needs a rule for the value it writes.

## Decision

- The three are fixers of the existing engine (`lib/fixers.mjs`, `gel fix`, `scripts/autofix.mjs`): same proof, same pull
  requests, same merge rules. No second system. One fixer per pull request.
- A fixer writes only a setting that is absent. A value a person wrote, `false` included, is never changed.
- A second run changes nothing. A shape the fixer does not know is listed as unresolved, never guessed.
- `dependabot-config`: each new entry is monthly, one grouped pull request at a time, without majors, in the folders that hold a
  lockfile. The GEL pins are ignored there, because `scripts/bump-pins.mjs` moves them.
- `workflow-timeouts`: 60 minutes. The longest finished run of any org job without a limit took 21 minutes on that day. The
  result must read as the same workflow plus that key, or nothing is written.
- `gel fix` marks a file a fixer creates as known to git (`git add -N`) before it scores the result: guards list tracked files,
  so a fixer that creates the very file its guard looks for scored "not better".

## Alternatives

- Weekly entries, as most repos have: four times the CI runs across 80 repos. Alerts have their own job (ADR 0013).
- One organisation-wide config: Dependabot reads its version updates from each repo only.
- A model that writes the config: not repeatable (ADR 0002).

## Consequences

- Repos that never had Dependabot start to get its pull requests, at most one open per entry. The merge job lands the green ones.
- Reverting the one commit undoes a fix. The loop would offer it again: turn the guard off in `docs/gel.json` to say no.
