# 0111. A warning ends: it blocks what is new, or it goes

Date: 2026-12-28. Status: accepted, as step 8 of [ADR 0102](0102-a-level-is-earned-and-a-mistake-seen-twice-becomes-a-rule.md). The owner asked for all of its steps.

## Context

The public repositories had 4,254 open findings on that day, all of them warnings, and 15 findings were judged. A warning nobody acts on teaches people to skip the report. Two things held it up:

- **Block or nothing.** A check that blocks also stops a pull request for what was in the file before. So nobody turned one on where old findings are left.
- **Nobody judged.** A check may block after five judged findings, and no job asked for them.

A look at six of the checks showed why judging comes first. `sri-integrity` asked for a fixed hash on our own `bar.js`, which we change ourselves: the hash would stop the bar on every page at the next deploy. In the 52 files Cilytics names for it, 109 of 113 findings were about our own hosts.

## Decision

- **A third way next to `report` and `block`.** A house names checks in `"new"` (`house/<name>/house.json`). Such a check still warns about what is there, and blocks what a pull request adds. GEL runs it on the changed files as they were at the base and as they are. A finding is new when the file has more of its kind than before and its line was not among the old ones. A moved line, a renamed file and an old line that was changed are not new.
- **The way in is judged findings.** `gel selftest` fails when a check in `"new"` has fewer than five judged findings, or under 95% of them were right. A check that looks at the whole repository can't be in it.
- **The fix list asks for the judging.** One line at a time, "Warnings to judge:", for the check with the most open warnings, with ten places from different files. It doesn't make gel red, and it shares the place that is kept for what sites lack. Checks of the whole repository come last.
- **A verdict has a reason.** A line in `docs/gel-labels.json` says `repo` and `why` too. Whoever wrote the check does not judge it ([ADR 0035](0035-what-gel-does-not-automate.md)). A wrong finding becomes a good case, and the check gets narrower.
- **Out** stays with the monthly report ([ADR 0090](0090-a-monthly-report-names-the-checks-that-may-go.md)): more than 20% wrong of five judged, or nothing found in 90 days.
- **`sri-integrity` leaves our own hosts out** (`"own_hosts"`).

A repository that gives a check its own level in `docs/gel.json`, or has `"mode": "report"`, keeps that.

`"new"` starts empty. No check has the five right ones yet.

## Alternatives

- **Freeze today's counts in every repository.** A baseline per file in about a hundred repositories, for every check, and each goes stale. The base of the pull request is always there.
- **Switch the big ones on now and see.** `sri-integrity` alone would have blocked every page that takes our bar.
- **14 days and then block, judged or not.** Time says nothing about whether a check is right.

## Consequences

- The check runs twice on the changed files, only for the names in the list and only when it found something.
- Two equal lines count as one kind: who fixes one old finding and adds one new one of the same kind in the same file is not stopped. It got no worse.
- The judging takes one of the fixer's places now and then.
