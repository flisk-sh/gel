# GEL

Checks that run on a repository's files and pull requests, and the fixes for what they find.

## Language

**Guard**:
One named check that passes or returns findings.
_Avoid_: rule, linter (a "rule" here means a SonarCloud or CodeQL rule)
_Except_: loadRules

**Finding**:
One problem a guard reports, at a file and line.
_Avoid_: issue (means a GitHub issue), alert (means a scanner's)

**Fixer**:
Code that rewrites files so that a guard's findings go away.
_Avoid_: autofix (the nightly run of the fixers)

**Level**:
What a finding does in a repo: **report** warns, **block** fails the check, off skips the guard.

**Kind**:
What a project has that a guard can look at, such as `docker` or `site`. A guard with none of its kinds in a repository **does not apply** there, which is not a pass.
_Avoid_: type, category

**Core**:
The guards for everyone, in `guards/`.

**House**:
The checks, levels and values of one organisation, on top of Core. Ours is `house/flisk/`.
_Avoid_: custom rules, private rules (our house is public)

**Card**:
The `check.json` next to a guard: its set, kinds, what it finds, the exact rule and why it is here. The README, `docs/guards.md` and the site are written from it.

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
What a visitor gets of their own on the landing page before any sign-in, and finds again on the next visit. Checked by the `endowment` guard from a real logged-out visit.
_Avoid_: retention (that follows people; Flisk Analytics cannot)

**Endowed share**:
Endowed visitors divided by visitors in the window: how many got something of their own.

**Kept rate**:
Owned things still alive or used, divided by owned things made at least `kept_after_days` ago. The product counts it from its own store.

**Org job**:
A GEL workflow that writes the same kind of change into every flisk-sh repo and opens a PR there for the merge job (`ORG_JOBS` in `lib/merge-green.mjs`). The pin bump is one.
_Avoid_: fleet (the name of the product at fleet.flisk.si, never used for GEL's own jobs)

**Batch branch**:
`gel/batch`, the one branch per repo where the `Batch org changes` workflow puts every pending org-job change, one commit per producer.
_Avoid_: fleet branch
