# 0017. Global installs, unpinned runners and conflicting PRs are fixed by rule

Date: 2026-12-22. Status: accepted.

## Context

The first full code-scanning autofix run after the GEL App could read alerts (2026-12-21) said "not better (0 -> 0)" for ten repos
that each kept an open `githubactions:S6505` alert. All ten were `npm install --global ...` lines: `install-ignore-scripts` skips
global installs on purpose, `workflow-global-install` counts them but had no fixer, so the loop had nothing to change. Other gaps
showed in the same run: a line with two installs (`bun install --frozen-lockfile || bun install`) got only its first one fixed;
`yarn)` in a `case` was read as a Yarn install; Yarn 2+ has no `--ignore-scripts` flag; an unpinned `bunx tsc` was left although
the repo depends on typescript; and a loop PR with a merge conflict in a workflow file stayed "already open" for ever, because
the conflict job does not resolve workflow files and only a red check made the loop rebuild.

## Decision

- `workflow-global-install` is a fixer. It adds `--ignore-scripts` to a global install and pins `@latest` (or no version) to the
  version the registry serves when the fix runs. The PR runs the repo's own CI before it merges, so a package that needs its
  install script, or a version that breaks the job, turns the PR red instead of landing.
- `install-ignore-scripts` fixes every install on a line, uses `YARN_ENABLE_SCRIPTS=false` for Yarn 2+ (`--immutable`), never
  edits a `yarn)` label, and puts `--no-install` (`--no` for npx) on a runner whose package some `package.json` of the repo
  depends on. A runner of a package the repo does not depend on is left for a person.
- A loop PR with only the loop's commits that conflicts with the default branch is rebuilt from today's default branch, like a red one.
- Both fixers also watch `githubactions:S8543` in `ALERT_RULES`.

## Alternatives

- Make `install-ignore-scripts` count global installs: it would turn every repo's blocking check red until its baseline is rewritten.
- Pin to a version file in each repo: more moving parts for a one-line install.

## Consequences

- A global install is pinned and no longer follows `latest`; nobody bumps it unless a person or a later run does.
- `bun x` needs the tool in `node_modules`: the install step before it must run in the same folder (the PR's CI shows if not).
