# 0072. A person renews the date on a security contact

Date: 2026-12-26. Status: accepted. The owner picked this rule from the list of review comments.

## Context

Reviews of flisk-sh/grow#163 and flisk-sh/learn#75 asked who would remember the fixed `Expires:` date in a `security.txt`. Some sites test
that the date is not over yet, so their checks go red on that day, on whatever pull request is open. Two dates run out on 1 June 2027.

## Decision

- The guard `security-txt-expiry` reports a date that is over or less than 180 days away.
- The fixer writes the first day of a month, less than a year ahead: RFC 9116 recommends less than a year. The date is the same all month,
  so a pull request that is built again does not change.
- `autoMerge` and `inPr` are false. The date promises that somebody reads the contact, and no check can prove that.

## Alternatives

- Merge on green checks: the date would never run out, also when nobody reads the address any more. Then it says nothing.
- Work the date out at run time, as run-my-agents does: the same promise without a person. A repository may still choose it, and the guard
  leaves it alone.
- Report only: the comment asked who would remember, and a finding in `report` is easy to miss.

## Consequences

- About every five months each site with a fixed date gets one small pull request that waits for a person.
