# 0074. The fix report counts rework, not only merges

Date: 2026-12-27. Status: accepted. The owner picked it from the list of what 2026-12-26 taught.

## Context

On 2026-12-26 the report said that 97% of the fixes of 30 days had merged and none was reverted. On the same day a reviewer asked for
changes on 5 of the 14 pull requests of the rules for paths and search links, and 2 more were red. Most of them merged later, after somebody had
rebuilt files, sorted imports or changed tests. The report counted those like a fix that needed nobody.

## Decision

- A finished fix is **right the first time** when it merged, no reviewer asked for a change, nobody but GEL added a commit, and GEL did
  not have to build it again. `reworkOf` in `lib/first-try.mjs` is the one place that says so.
- `fix-report.md` gives that share for all fixers together and for each one. Closed ones count against it; open ones are left out.
- A fix that was undone later is not right either. A revert is found by GitHub's title or by the number it names, `revert: ... (#303)`.
- A merge of the default branch into the pull request is not a correction.

## Alternatives

- Count reverts only: there were none, and 7 of 14 still cost somebody time.
- Count failed checks: GitHub keeps them for the last commit only, so a red one that was built again looks clean.

## Consequences

- The number is a little too strict: GEL also builds a pull request again when it only conflicts with the default branch, and a fix closed
  because the finding was gone counts as closed.
- The report is public, so a bad share is public too. It still names no repository.
