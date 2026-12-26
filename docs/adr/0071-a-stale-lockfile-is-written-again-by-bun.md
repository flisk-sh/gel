# 0071. A stale lockfile is written again by Bun and merges on green checks

Date: 2026-12-26. Status: accepted. The owner picked this rule from the list of review comments.

## Context

Dependabot raised a version in `services/billing/billing-api/package.json` and left the `bun.lock` beside it alone
(flisk-sh/flisk-saas-starter#54 and #61). That folder is a workspace member with a lockfile of its own. From inside the workspace Bun reads
only the root's lockfile, so nobody saw that the other one no longer installs. Two lockfiles in that repository are behind today, by 6 and
7 packages, and `bun install --frozen-lockfile` stops on a copy of either folder.
ADR-0010 syncs a lockfile only as part of an install fix, and only one that `bun install --frozen-lockfile` refuses from inside the workspace.

## Decision

- The guard `stale-lockfile` compares each package.json with its entry in `bun.lock`. It needs no network and no Bun.
- The fixer runs `bun install --lockfile-only --ignore-scripts`. For a member with its own lockfile it does so in a copy outside the
  workspace, because Bun would write the root's lockfile instead.
- `autoMerge` is true: package.json, which a person or Dependabot already merged, names the versions. `inPr` is false: it needs the network.
- The old lockfile stays when the format version would change, because an older Bun in the project's image could not read the new one.

## Alternatives

- Compare only what a frozen install refuses: Bun accepts a changed range as long as the locked version fits it, so the drift would stay
  hidden until the next change. It also needs Bun in every guard run.
- Fix the pull request of Dependabot: the guard reports there, but a push from GEL would stop Dependabot from updating its own branch.
- Delete the lockfiles inside a workspace: a Docker build that copies one folder needs them.

## Consequences

- Versions can move that no check of the repository runs with, when only an image build uses that lockfile. The pull request says so.
- npm, pnpm and yarn lockfiles are not covered.
