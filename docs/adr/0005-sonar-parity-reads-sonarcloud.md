# The weekly comparison reads SonarCloud, not code-scanning alerts

## Context

The comparison needs every open security issue in the org. No token GEL has can read GitHub code-scanning alerts across repos.

## Decision

`scripts/sonar-parity.mjs` reads SonarCloud's public API and fetches files with the workflow's token. Each file is read at the commit SonarCloud last analysed (`project_analyses`), because its line numbers are from that commit, not from the default branch.

## Alternatives

Give the flisk-gel App the code scanning permission (more access for a weekly report); use a personal token with that scope (tied to one person).

## Consequences

The job needs no secret. CodeQL-only findings and private SonarCloud projects are not compared.
