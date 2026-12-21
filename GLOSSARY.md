# GEL

Checks that run on a repository's files and pull requests, and the fixes for what they find.

## Language

**Guard**:
One named check that passes or returns findings.
_Avoid_: rule, linter (a "rule" here means a SonarCloud or CodeQL rule)

**Finding**:
One problem a guard reports, at a file and line.
_Avoid_: issue (means a GitHub issue), alert (means a scanner's)

**Fixer**:
Code that rewrites files so that a guard's findings go away.
_Avoid_: autofix (the nightly run of the fixers)

**Level**:
What a finding does in a repo: **report** warns, **block** fails the check, off skips the guard.

**Baseline**:
The number of findings a repo's file is allowed to keep, frozen so it can only go down.
_Avoid_: allowlist, ignore

**Pin**:
The GEL commit SHA a repo's workflow runs.
_Avoid_: version

**Pin bump**:
The pull request that moves a repo's pin to a newer commit.

**Lane**:
The risk class of a change, from its files: A is docs and tests, B is product code, C needs a person's approval.

**Endowment**:
What a user owns after first use, given before any sign-in wall, and whether they keep it. Measured by the `endowment` guard from counts of owned things, not from people.
_Avoid_: retention (that follows people; Flisk Analytics cannot)

**Endowed share**:
Endowed visitors divided by visitors in the window: how many got something of their own.

**Kept rate**:
Owned things still alive or used, divided by owned things made at least `kept_after_days` ago. The product counts it from its own store.
