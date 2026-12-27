# 0090. A monthly report names the checks that may go

Date: 2026-12-27. Status: accepted, as step 7 of [ADR 0082](0082-guards-are-split-into-core-and-house.md), part 4.

## Context

Checks come in and none goes out. ADR 0082 asks for a report that says where each one applied, what it found and what was wrong. GitHub keeps the run records of a repository for 30 days,
and the report looks back 90.

## Decision

- `Keep report` runs once a month. It reads up to ten `gel-record` artifacts of each repository, spread over the last 30 days, and keeps one line of numbers per check on the `keep-report` branch.
- A check **may go** when for 90 days of looks it applied nowhere or found nothing, or when more than 20% of at least five judged findings (`docs/gel-labels.json`) were wrong.
- A check with `"keep"` on its card (`key`, `access` or `data`), or with a risk as its reason, stays however quiet it is.
- The report holds numbers and no repository names, and it opens no pull request. A person removes a check.

## Alternatives

- **Run GEL on every repository for the report.** It would not see pull requests, so the checks that compare one with its base would look as if they applied nowhere.
- **Read Cilytics.** It has the newest run of each public repository only.

## Consequences

- The first check can be named after four looks, in about three months.
- Ten runs of a repository are a sample. A finding that was fixed within its pull request can be missed, which is why a person decides.
