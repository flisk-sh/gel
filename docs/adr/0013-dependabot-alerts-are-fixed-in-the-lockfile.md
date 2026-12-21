# 0013. Dependabot alerts are fixed by a fleet job, in the lockfile

Date: 2026-12-21. Status: accepted.

## Context

GEL fixed code-scanning alerts (CodeQL, SonarCloud) but never read Dependabot alerts. A repo's own Dependabot config opens
version-update PRs only for directories it lists, caps them per repo, and cannot move a package bundled inside another one.
In flisk-sh/flisk-cli seven alerts stayed open for weeks: no job looked at them, and nothing said why they had no PR.

## Decision

`scripts/dependabot-alerts.mjs` (workflow `Fix Dependabot alerts`, three times a day) reads the org's open alerts, and for each
npm `package-lock.json` runs `npm update <pkg> --package-lock-only --ignore-scripts`. One PR per repo on `gel/dependabot-alert`,
merged by the merge-green job. Alerts it cannot fix are printed with the reason: no patch yet, bundled inside another package,
held by a parent's range, or not an npm lockfile.

## Alternatives

- Turn on GitHub's Dependabot security updates only: they skip directories the config leaves out and still cannot move bundled packages.
- A fixer in `lib/fixers.mjs`: those are driven by guard findings; an alert is not a file finding, and the loop needs the network.

## Consequences

- Needs the flisk-gel App permission "Dependabot alerts: read" (org). Without it the run stops and says so.
- npm lockfiles are rewritten, and a package.json with no lockfile next to it gets the range of a direct dependency raised within the same major; bun, pip and others are reported, not fixed.
- A package a lockfile cannot move needs a person, or a new release upstream: the run log says which.
