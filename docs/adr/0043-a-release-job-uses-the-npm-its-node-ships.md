# 0043. A release job uses the npm its Node ships

Date: 2026-12-24. Status: accepted. The owner asked GEL to fix flisk-cli's Dependabot alert 60.

## Context

flisk-cli pins an npm for its release job in `.github/npm-cli`. On 2026-12-24 that lockfile had five open alerts (promzard, tar twice,
minimatch, postcss-selector-parser). All five packages are bundled inside npm, so no lockfile change moves them, and promzard has no
patched version at all. The Dependabot job (ADR 0013) logged the reason every six hours and nothing changed.

The pin was there for trusted publishing, which needs npm 11.5.1. Node 24.5.0 and newer ship that. Four other repositories install
npm 12 for the same reason: flisk-export, flisk-import, create-flisk and create-microservices.

## Decision

- The guard `redundant-npm-install` reports such a step only where the job does the same without it: its Node is 24.5.0 or newer, the
  step says it is for trusted publishing, and every npm command written in the job works the same in npm 11 and 12.
- The fixer takes the step out. A folder under `.github/` that holds only the npm pin goes too, with its Dependabot entry, unless another
  file reads it. Read as YAML, nothing else changes. Its pull requests merge themselves on green checks,
  except in flisk-cli: there it is a draft that waits for the owner, because flisk-cli decides itself what goes into its release (25 December).
- It leaves alone: Node 22 (create-flisk: no Node 22 has npm 11.5.1), `--json` (create-microservices: npm 12 changed its shape) and
  dist-tags (flisk-import).

## Alternatives

- Dismiss the alerts by rule: the App would need write access to alerts, and GEL dismisses none (ADR 0021, ADR 0029).
- Wait for npm: 12.2.3 is the newest and bundles all five.
- Patch npm after installing it: the release would run an npm nobody else runs.

## Consequences

- The alerts close because the repository no longer has that dependency. The npm inside Node bundles some of the same packages, and
  Dependabot does not read those. A new Node brings the fix, and the job no longer runs a second copy.
- No check publishes, so a wrong removal shows at the next release. One revert brings the step back.
- npm commands inside a script the job calls are not seen.
- An alert with no patch in a package the repository does need (koa in flisk-cli's Feathers example) still waits for its maintainer.
