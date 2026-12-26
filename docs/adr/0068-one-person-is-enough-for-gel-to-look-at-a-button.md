# 0068. One person is enough for GEL to look at a button

Date: 2026-12-26. Status: proposed. It waits for the owner. Changes the thresholds of [ADR 0064](0064-gel-fixes-what-visitors-run-into.md).

## Context

The owner saw five issues in Flisk Analytics, each with "GEL waits: not sure yet from one person", and asked why none was fixed. We looked at each one:

| Issue | What it was |
| --- | --- |
| "Start free" on the quickstart of flisk.sh | a real fault, fixed by hand on December 21, before GEL had this rule |
| quickstart opened again and again | the same person and the same fault |
| FAQ opened again and again | the same visit, two minutes earlier |
| "Read the api logs" on the home page of flisk.sh | a real fault there: a press before the demo had loaded was lost. It fits what was seen, which does not prove it |
| `/watch` of videos.flisk.si opened again and again | probably a false alarm: every film had this one address until December 25 |

Both buttons were real faults, from one person each. A button needed two people or three presses that failed. Our sites have few visitors: a second person may never come, and an issue is gone after
seven days. So the rule kept GEL from the best signs it gets.

Waiting for more people protects against a wrong change. GEL has better protection: it opens the live site first, changes nothing when the button works, and needs a test that fails without the fix.

## Decision

1. **A button counts from one person and one time on**: `button_goes_nowhere` and `pressed_again`, as `failed` already did. (`pressed_again` is three presses by itself.)
2. **A page alone still needs three people**: `page_again` and `looked_for_help`. It is a question and not a fault, and analytics does not publish one person's pages: that showed search
   words once ([analytics ADR 0012](https://github.com/flisk-sh/analytics/blob/main/docs/adr/0012-issues-are-shown-first-and-go-to-gel.md)). `page_again` said two here, which could never happen.
3. The limits stay: at most 2 issues a run, a look is written down, and the issue then rests until it is seen again.

## Alternatives

- **Leave it.** Rejected: on a site with a few visitors a day it means that nearly nothing is fixed.
- **Send pages from one person on too.** Rejected: of three, two were the traces of a button fault and one was no fault, and it would publish one person's steps.
- **A threshold that depends on the number of visitors.** Rejected for now: more to explain and to get wrong, for the same result on every site we have.

## Consequences

- More looks that end in `works`. Each costs a part of a run of the cloud task, never a change.
- Somebody can cause a look with one press instead of three. It was already possible, and it still cannot put words in the list.
- It does not help while the cloud task cannot run. After ADR 0064 went live on December 25 it was due three times by noon on December 26 and reported no run; the last one
  ended at the usage limit. So it had not yet looked at any issue.
