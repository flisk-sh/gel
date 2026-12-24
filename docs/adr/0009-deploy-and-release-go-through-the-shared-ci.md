# ADR-0009: Deploy and release go through the shared CI, and the guard blocks

## Context

flisk-sh repos each wrote their own deploy and release workflows. Some had no live check, some no rollback, and a fix
had to be made once per repo. flisk-sh/.github now holds the shared parts: `deploy-worker.yml`, `actions/safe-deploy`,
`release-gate.yml` and `action-release.yml`. Nothing made a repo use them.

## Decision

The `shared-ci` guard fails a flisk-sh repo whose workflow deploys without the shared deploy, or publishes without the
shared release gate. It blocks with no config, and `bump-pins` never lists it as `report`. A repo that must differ says so
in `docs/gel.json` (`"shared-ci": "report"`), where a reviewer sees it. Outside flisk-sh the guard says nothing.

## Alternatives

- Report first and promote later: the usual path (ADR-0001), but the owner asked for a rule that forces.
- A fixer that rewrites each workflow: release jobs differ too much for a safe rewrite.

## Consequences

A repo with its own deploy or release workflow cannot take a new GEL pin until it moves to the shared CI. It reads lines
and jobs, not data flow (ADR-0003): a deploy hidden in a script file is not seen.

## Update (2026-12-21): a Worker uses `deploy-worker.yml`, not just the safe-deploy step

The first version also accepted a job of its own with the `actions/safe-deploy` step. That left each Worker repo writing its
own install, test, database and `wrangler deploy` lines around it, and a fix to the shared workflow (for example the
`--tag <commit>` that tells a trace which deploy it came from) reached only the repos that called it. The guard now fails a
`wrangler deploy` inside a `safe-deploy` step too. `safe-deploy` alone stays allowed for a site or Pages deploy
(`wrangler pages deploy`), which `deploy-worker.yml` is not for. The guard still blocks by default and a repo may still say
`"shared-ci": "report"` in `docs/gel.json`, where a reviewer sees it.

Consequence: a repo with a Worker deployed through its own `safe-deploy` job cannot take a new GEL pin until it calls
`deploy-worker.yml` (ADR-0009 hold in `bump-pins`). The workflow takes `build` (extra steps), `test`, `database`,
`environment` and `bun_version` for what a repo does differently.

## Update (2026-12-24): a held repo is an issue, not a line nobody reads

flisk-cli and flisk-demo-worker were held from 2026-12-21, and no log or alarm said so. flisk-cli ran a GEL 159 commits old, whose
fixed bugs still blocked its pull requests. `Batch org changes` now opens one issue per held repo in flisk-sh/gel and closes it
once the pin gets through.
