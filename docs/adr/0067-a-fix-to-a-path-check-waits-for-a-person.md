# 0067. A fix to a path check waits for a person

Date: 2026-12-26. Status: accepted. The owner picked this rule from the list of review comments.

## Context

Reviews of flisk-sh/flisk-cli#856 named `relative(root, file).startsWith("..")` twice: it refuses `..assets`, a folder inside the project.
Most of these lines guard against a path that leaves the project.

## Decision

- The guard `path-outside` reports the check only where the value provably comes from `relative()` of a path module.
- The fixer writes `rel === ".." || rel.startsWith(`..${sep}`)`. Every path that leaves the folder is still refused: `relative()`
  returns a normalized path, so one that leaves starts with the segment `..`, or is absolute (another Windows drive).
- `autoMerge` and `inPr` are false: an open pull request merges on green checks, so a fix pushed into one would land unread too. ADR 0002 lets a fixer merge itself where the program does what it did before. Here the check accepts more than
  before, and it is often a security check.

## Alternatives

- Merge on green checks: no repository tests its path checks with such a name, so green says nothing.
- Report only: the comment would come back, and the right form is easy to get wrong (flisk-cli#856 brought the old one back once).
- A shared helper in each repository: more code to own for one line.

## Consequences

- On Windows, a path component that is two dots and a space reaches the file system as written by the caller. The old check refused it
  by accident. `isAbsolute` and a symlink check beside it still apply.
