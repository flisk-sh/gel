# 0047. A synced copy needs no test of its own, and no pull request by hand

Date: 2026-12-24. Status: accepted (the owner asked for the cause to be fixed in GEL).

## Context

`service-jwt.js` has its source and tests in flisk-sh/connectors. Eleven other repositories keep an exact copy, and their CI
compares it with the source. When the source changed (connectors#421), an agent opened eleven pull requests by hand, and
seven were red: `tests-with-change` asked each for a test of a file that is tested elsewhere (flisk-inference#236, bot#96, chat#1160,
host#202, learn#187, fleet#283, platform#45). Some were merged red. Until each landed, every other pull request in that
repository failed the comparison.

## Decision

1. **The batch carries the copy.** The producer `service-jwt` (`lib/batch/service-jwt.mjs`) brings the file to every repository
   that has `scripts/sync-service-jwt.mjs`. The repository's own checks still decide whether it merges.
2. **`tests-with-change` does not ask for a test of a proven copy.** `<name>.js` is one when `sync-<name>.mjs` lies in a `scripts`
   folder of the same package, names the file and a flisk-sh source, a workflow runs it with `--check`, and the pull request
   changes neither. A copy edited by hand fails that check. Any other product file in the pull request is judged as before.

## Alternatives

- **Move the source to `templates/shared` (ADR 0014).** The marker and the pin would do the rest, but the contract belongs to
  connectors, where its ADRs and tests are, and all twelve repositories would have to change at once.
- **Write a test in every repository.** It would test the source again, eleven times. A repository that uses a new feature of the
  file changes its own code, and that change still needs a test.
- **Exempt the file name.** Then a copy edited by hand passes in a repository that has no comparison.

## Consequences

- A change in connectors reaches the copies within 6 hours, or at once with
  `gh workflow run "Batch org changes" -R flisk-sh/gel -f producers=service-jwt`. Until then the comparison is red there.
- The merge job may not merge in `ship` (`NO_APP_MERGE`), so its pull request waits for a person.
- Another file shared this way passes the guard by the same rule, but needs a producer to travel by itself.
