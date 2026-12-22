# 0021. GEL fixes CodeQL alerts with GitHub's autofix and shows what stays open

Date: 2026-12-22. Status: accepted. Changes ADR 0002 for this one fixer.

## Context

The owner saw "0" on pull requests while the org had 440 open code-scanning alerts, four of them critical. Every part was
right on its own terms: SonarCloud counts issues a pull request adds, the GEL check scans changed files with its own patterns,
and most guards only report. Nothing said what is open on the default branch, and no fixer covered any critical alert.

A rule can rewrite a pattern that repeats. Most CodeQL alerts (command lines, redirects, rate limits) are one of a kind and
need the code around them. GitHub writes a fix for a CodeQL alert through its API (`code-scanning/alerts/{n}/autofix`), free
for public repositories. On the first three alerts tried it answered within a minute. Two fixes kept behaviour. The third, for
a critical alert, refused every argument with a space in it: safe, and wrong for the product.

## Decision

A `Code alerts` workflow runs after the nightly autofix, most severe alerts first, one pull request per repository and rule:

- The change is refused when it touches a file other than the ones the alerts name, a test, a workflow or a manifest, or is over 80 lines.
- **Rules whose fix is local** (`SAFE_RULES` in `lib/fix-alerts.mjs`: entity order, tag filters, escaping, weak random values) merge themselves.
  The fix must edit the lines each alert names. Every check must be green, one of them must be a test or build, and CodeQL must
  have scanned the pull request as it is now and found none of that rule. (GitHub does not mark an alert fixed on a pull request.)
  They use a `gel/fix-*` branch, which `tests-with-change` already exempts: the repository's own tests judge a local rewrite.
- **Every other rule** gets a draft pull request. The merge job leaves drafts alone, so a change in behaviour is looked at first.
  Its `gel/alert-*` branch is not exempt from `tests-with-change`: new behaviour needs a test before it can merge.
- A fix whose checks fail, draft or not, is closed by the next run. A fix closed without a merge, by the job or a person, is not opened
  again. (First run, 2026-12-22: five of eight drafts failed their repository's own tests or lint.)
- Each run prints the open alerts of the whole org by severity, and how many are covered. "0 opened" is never the only line.
- Its public text names an alert by number only, never what is wrong or where.

SonarCloud alerts have no such API. They stay with the rule-based fixers and are counted as not covered.

## Alternatives

- Merge every generated fix on green CI: most of these repositories do not test the flagged path, as the third try showed.
- Another model with our own prompt: more to run and to pay for, and GitHub's already sees the data flow CodeQL found.

## Consequences

- The flisk-gel App needs "Code scanning alerts: write". It also lets the App dismiss alerts; this code never does.
  Without it the job reports the numbers, says what is missing and opens nothing.
- False alarms get a fix too when it is local. Others stay open or in a draft until a person dismisses the alert.
