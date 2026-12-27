# 0078. GEL looks at issues of 30 days, and at a page that one visitor opened again and again

Date: 2026-12-27. Status: accepted by the owner. Changes [ADR 0064](0064-gel-fixes-what-visitors-run-into.md) and the limits of [ADR 0068](0068-one-person-is-enough-for-gel-to-look-at-a-button.md).

## Context

The Issues card of Flisk Analytics covers 30 days since December 26. The list that GEL reads had 7. The owner saw four issues that GEL would not look at and asked for GEL to fix them. All four
were settled before GEL had the rule: the "Start free" button was repaired by hand on December 21, two pages belonged to the same visit, and `/watch` was one address for every film until
December 25. GEL could not say so, because nothing had put them on its list.

ADR 0068 kept pages at three people, for two reasons: most page signs were the traces of a button fault, and the list is public. Analytics now takes such a trace as part of the button's
problem, and publishes a page from one visit only within limits that the owner agreed to
([analytics ADR 0018](https://github.com/flisk-sh/analytics/blob/main/docs/adr/0018-gel-gets-thirty-days-and-pages-from-one-visit.md)).

## Decision

1. **The list covers 30 days.** GEL looks once at each button problem, however old. "Works now" is an answer, and the card shows it.
2. **A page counts from one visit that opened it 7 times or more**, or from three visits within a week as before. `looked_for_help` still needs three.
3. **An issue without numbers is enough.** The list is public, so analytics leaves out how many and at what time when that could point to one person: of everything older than a week, and of a page
   that one visit opened. It has counted already.
4. **A page rests for 14 days after a look or a fix**, also when somebody opens it often again. A button still waits again at the next press that fails.
5. The limit stays at 2 issues a run, buttons first, because analytics sorts them so.
6. **The pull request of a fix is asked for by its branch name.** Before, GEL read the 100 pull requests that changed last. A repository can have more than that in 30 days, and a fixed issue would wait again.

## Alternatives

- **Every page from four openings on.** Rejected: that is a normal visit to a page with a guide, and the few looks a day would go to those.
- **Look again at a page each time it is seen.** Rejected: a busy page would take a look every day and get the same answer.
- **Keep a list of issues that were fixed by hand.** Rejected: somebody would have to write it. A look finds out by itself.

## Consequences

- At most 8 looks a day, as before. More of them end in `works` or `unclear`.
- A page that a fix did not help waits up to 14 days for the next look.
- A fix on another branch name than `claude/<repo>-fix-visitor-<id>` is not seen. The guide and the task already ask for exactly that name.
