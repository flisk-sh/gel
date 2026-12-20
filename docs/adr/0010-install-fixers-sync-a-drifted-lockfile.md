# ADR-0010: The install fixers sync a drifted lockfile in their own PR

## Context

The `frozen-install` and `install-ignore-scripts` fixers add `--frozen-lockfile` to a workflow install. When the repo's
lockfile was behind `package.json`, #342 made them skip the freeze, because a frozen install would fail. That kept CI
green, but the finding never cleared, and the alarm issues stayed open (#325, #298; flisk-template-launch#58). The only way
out was a person or agent syncing the lockfile by hand (readme-score#137).

## Decision

Before these two fixers run, `gel fix` calls `lib/lock-sync.mjs`. For each lockfile that is out of date, it regenerates the
lockfile from `package.json` with no install and no lifecycle scripts: `bun install --lockfile-only --ignore-scripts` or
`npm install --package-lock-only --ignore-scripts`. It then checks the lockfile again. The fixer then freezes the line, and
the PR carries the lockfile. `lib/fixers.mjs` lets these two fixers include `bun.lock`, `bun.lockb` and
`package-lock.json`. A lockfile is put back byte for byte if it still fails the check, or if no line was frozen.

## Alternatives

- Keep skipping the freeze: the finding and its alarm stay open forever.
- A separate lockfile-sync fixer and PR: two PRs fix one problem, and the install PR stays red until the other merges.
- Run a full `bun install`: it would run dependency scripts with the job's token, the thing S6505 forbids.

## Consequences

An install-fix PR may change resolved dependency versions within the ranges `package.json` already allows. The repo's own
CI runs on the PR before it merges itself, so a version that breaks the tests keeps it red, and a person sees the lockfile
diff. pnpm and yarn lockfiles are not synced: the fixer still skips the freeze for them.
