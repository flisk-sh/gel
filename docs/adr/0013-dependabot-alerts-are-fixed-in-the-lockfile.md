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

Amended 2026-12-21: an alert whose manifest is a bare `package.json` (Dependabot reads the range there when it cannot read the
lockfile, as with `bun.lock`; 119 of 133 open alerts that day) is fixed by raising that range to the patched version, keeping its
operator (`^5.0.0` to `^6.4.6`), and regenerating the lockfiles that cover the directory: the workspace root's, and the directory's
own, which is regenerated as a lone project because member CI installs it frozen. `bun install --lockfile-only --ignore-scripts` or
`npm install --package-lock-only --ignore-scripts`; nothing is installed and no script runs. The PR marks a move across a major version,
since often no patch exists on the current major; the merge-green job merges it only once the repo's checks pass.

Amended again 2026-12-21: when `npm update <pkg>` leaves a package unpatched because a parent's own range holds it (socket.io 4.7.2
pins engine.io `~6.5.2`), the job runs `npm update` again with those parents added, up to three levels, still inside the manifest's
ranges. Only what is still unpatched after that is reported as held by a parent's range. flisk-task-starter's engine.io, ws and
cookie alerts were held this way, and gel's own PR there failed dependency review on engine.io 6.5.5.

## Alternatives

- Turn on GitHub's Dependabot security updates only: they skip directories the config leaves out and still cannot move bundled packages.
- A fixer in `lib/fixers.mjs`: those are driven by guard findings; an alert is not a file finding, and the loop needs the network.

## Consequences

- Needs the flisk-gel App permission "Dependabot alerts: read" (org). Without it the run stops and says so.
- npm lockfiles are rewritten in place; a bare package.json has its range raised and its bun.lock or package-lock.json regenerated.
  pnpm, yarn, bun.lockb, pip and others are reported, not fixed, and so is a range that is not a plain `^`, `~`, `>=` or exact version.
- A major move can break a repo's build; its checks then stay red, the merge job does not merge it, and a person makes the code change.
- A package a lockfile cannot move needs a person, or a new release upstream: the run log says which.
