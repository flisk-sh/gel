# 0076. A code fix runs the repository's own checks before it opens

Date: 2026-12-27. Status: accepted. The owner picked it from the list of what 2026-12-26 taught.

## Context

A fixer that edits program code was judged by GEL's guards only. The repository's build, lint and tests ran after the pull request was open and a
reviewer was asked. On 2026-12-26 a reviewer rejected five such pull requests. In four, one command of the repository would have shown the gap: `cli/dist` was not
built again (flisk-cli#1398, #1399), the imports were out of order (run-my-agents#549), three tests still expected the old page (library#54).
Replayed on those four, this check fails the last two and writes exactly the six built files the reviewer asked for in the first two.
The fifth, a `#` in a folder's name (ship#143), it does not find.

## Decision

- Fixers marked `checked` run `build`, `lint` and `test` of the package each changed file belongs to, or the `verify` commands of `docs/gel.json`.
- A step that fails is run on a copy without the fix, then once more with it. Only a step that passes without the fix and fails twice with it
  stops the pull request. The stuck issue then names the command.
- Files that git tracks and only this fix makes the build change go into the pull request. **A person merges that one:** a package in the build could have written anything.
- It runs in a container with a copy of the repository and no token, as a user without rights. The job's token can write to every repository of the org.
  Only exit codes come back, and the content of those built files. Nothing on the runner runs from the copy, git included.
- One repository gets 8 minutes and a run 25, builds and lint first. What did not finish is named in the pull request, whose own CI still judges it.

## Alternatives

- Take the token out of the environment only: the parent process still has it, and the same user can read it there.
- A job without the token that hands over a patch: the same isolation, for a rewrite of the whole loop.
- Open the pull request as a draft until its CI is green: no reviewer reads a red one, but the built files are still missing.

## Consequences

- The log and the issue are public, so they name commands and never their output. Whoever repairs the rule runs the command again.
- Packages install without their scripts. A test that needs one fails with and without the fix, and is named as not checked.
- A large suite does not finish: flisk-cli's tests take longer than 8 minutes with both copies.
- The image is pinned by digest and has to be raised by hand.
