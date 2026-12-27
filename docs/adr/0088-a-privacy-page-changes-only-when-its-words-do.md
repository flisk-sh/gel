# ADR 0088: A privacy page changes only when its words do

- Date: 2026-12-27
- Amends: ADR 0058

## Context

The guard called a page stale when the hash of the code's facts changed. The hash also changes when GEL reads the code differently, or
finds a fact that a person had already written on the page. The fixer then opened a draft for the owner to approve that said nothing
new: on 2026-12-27, flisk-sh/grow#294 moved one line and the date, flisk-sh/library#58 added "The app sets this cookie:", and
flisk-sh/ranker#188 also turned "10 minutes" into "600 seconds" and moved a person's line to the end of its list.

## Decision

1. **Stale means other words.** The guard and the fixer write the new page in memory and compare it with the old one. Order, the date,
   the lines that only open a list and the way a lifetime is written do not count. The same words: no finding, no pull request.
2. **A lifetime of whole minutes is written in minutes.**
3. **A person's list line stays where it stood.**

## Consequences

- The marker of a page can name older facts than the code has. It is brought up to date with the next change of words.
- The words of the page moved to `house/flisk/privacy-page/words.mjs`, so that the guard can read them.
