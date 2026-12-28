# 0108. GEL reads the size of a change from its diff

Date: 2026-12-28. Status: accepted, as the first half of step 6 of [ADR 0102](0102-a-level-is-earned-and-a-mistake-seen-twice-becomes-a-rule.md). The owner asked for all of its steps.

## Context

The owner wants light gates for a patch, strict ones for a minor and a person for a major change. Most of our repositories have no version tags, and a number that the author chooses would be "patch" every time.

## Decision

The report of `gel run` on a pull request has one line more, for example: "Size: **minor**. a new address: /levels. Before it goes live: open it on a phone and a desktop, and press each new button."

| Size | What GEL looks for in the changed files |
| --- | --- |
| Major | a file about sign-in, money or a person's data; a dropped table or column; an address, page or command that is gone; a commit marked as breaking |
| Minor | a new address, page, command, button or dependency; a commit that calls itself a feature |
| Patch | none of these |

- **The title and a line `Size: major` in the description raise the size. Nothing lowers it.**
- What moves from one file to another is neither new nor gone. A copy that GEL keeps the same everywhere is judged where its source is; the house lists the others under `size.copies`.
- **It holds nothing back yet.** The size is in the record of each run too, so that its mistakes can be counted before a gate depends on it. The second half is the gates.

### Tried on 379 changes

The last changes on the default branch of chat, flisk-cli, platform, fleet, pages, search and analytics, at most 60 each, on 2026-12-28:

| Size | Changes |
| --- | --- |
| Patch | 297 |
| Minor | 77 |
| Major | 5: two that touch the sign-in to an AI, the move to one shared sign-in, a page that went away, a table that was dropped |

So 1 change in 76 would wait for a person. The first try, without the title, called 44 features a patch, and it called two addresses "gone" that had only moved into a list. Both are fixed.

## Alternatives

- **The lanes A, B and C.** They look at file names only and decide which tests run. A new page and a changed word are both lane B.
- **A model that judges the size.** Paid on every push, and two runs can disagree.
- **Compare the finished site before and after.** Better for pages, but it needs a build of every repository.

## Consequences

- An address that is put together from parts is not seen, nor is a page that a framework draws from data. The title or the `Size:` line covers those.
- Code in other languages than JavaScript and TypeScript only has the title, the dropped data and the `Size:` line.
- A fault in this line is printed and never stops the checks.
