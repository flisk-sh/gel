# 0106. A mistake seen twice goes on the fix list

Date: 2026-12-28. Status: accepted, as the second half of step 3 of [ADR 0102](0102-a-level-is-earned-and-a-mistake-seen-twice-becomes-a-rule.md). The owner asked for all of its steps.

## Context

By [ADR 0105](0105-a-fix-says-what-keeps-its-mistake-away.md) a fix names its kind of mistake and what keeps it away. Nobody reads those lines yet, so a kind can come back in a second repository and nobody asks for the rule.

## Decision

The hourly `Red default branches` run reads the merged fixes of the last 90 days that have both lines, with one search, and counts the kinds.

| Seen | Kept away so far by | What goes on the fix list |
| --- | --- | --- |
| twice in one repository | tests of one case | that repository: one test that goes over every place of the kind |
| in two repositories | tests of any sort | GEL: a check that finds the code from before each fix, and nothing after it |
| any number of times | a rule, a fixer or a shared file | nothing |

- The line begins with "Mistake seen again:". It does not make a repository red, and it shares the one place in a run that is kept for what sites lack.
- The line asks for a fix with the stronger `Keeps:` line, and that takes the line away.
- `red-defaults.md` and `red-defaults.json` show the record of all kinds.
- **Only members and apps are counted, and only public repositories.** The fixer reads these words, so a stranger must not write them, and the list is public.

## Alternatives

- **A job of its own with a list of its own.** One more thing that can stop unseen ([ADR 0040](0040-fewer-jobs-and-none-that-stops-unseen.md)).
- **An issue for each kind.** The fixer does not read issues, and somebody has to close them.
- **Count what the diffs have in common.** It finds the same file, not the same mistake.

## Consequences

- The record starts empty, because no fix had the lines before today.
- Two names for one kind are counted apart. The record is there to look up the name first.
- A kind that comes back although a rule exists is not on the list: the rule's own card and its judged findings are the place for that.
- To take it back: remove the search from `scripts/red-defaults.mjs`.
