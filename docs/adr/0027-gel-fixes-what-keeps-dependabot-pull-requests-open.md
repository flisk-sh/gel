# GEL fixes what keeps Dependabot pull requests open

Date: 2026-12-23. Status: accepted. Changes [ADR 0024](0024-config-gaps-are-fixed-by-rule-in-the-autofix-loop.md) on one point.

## Context

On 2026-12-23 the organisation had 33 open Dependabot pull requests. Most could not merge for a reason in our own config or
rules, so the next bump would stop the same way:

- **A stale root lockfile.** Dependabot was pointed at workspace members, so it changed their `package.json` and not the root
  `bun.lock`, and every frozen install failed. `dependabot-config` missed members that keep a lockfile of their own, and where it
  did report, the fixer never edited an entry a person wrote.
- **A test the merge job did not recognise.** It looked for `test`, `build` or `ci` in a check's name. Jobs named `Web` or
  `tunnel-logs` passed and did not count.
- **A bump with no version.** A Docker digest or a shared workflow's commit has none, so the job left it open.

## Decision

- `dependabot-config` reports a JavaScript entry that reads any workspace member, and its fixer points the entry at `/`.
- Any GitHub Actions job of the repository that is not a scanner or a guard counts as a test. A pull request that changes only
  workflow files needs any one passed check: the workflows that ran on it are its test.
- A Docker digest and a `flisk-sh/` workflow commit count as the same version.

## Alternatives

- Fix each pull request: the next one stops the same way.
- Refresh the root lockfile on Dependabot's branch: a second commit on every pull request, and Dependabot then stops rebasing it.
- A list of job names per repository: one more file in every repository to keep true.

## Consequences

- A job that tests nothing but is not named like a scanner now lets a bump merge.
- Lockfiles in workspace members are left in place and go stale. Deleting them is the repository's choice.
- Runtime major versions still wait for a person.
