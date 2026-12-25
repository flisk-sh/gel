# 0064. GEL fixes what visitors run into, from a guide it reads

Date: 2026-12-25. Status: accepted. The owner asked that GEL itself knows what to do with every issue that analytics finds, with nobody copying a request.

## Context

Flisk Analytics names what went wrong for visitors, for example a button that opens the page the person is already on
([analytics ADR 0012](https://github.com/flisk-sh/analytics/blob/main/docs/adr/0012-issues-are-shown-first-and-go-to-gel.md)). No check is red for it and Traces has no error.

The first plan was to add a line to the list of red repositories. It would have failed as Trace groups first did (ADR 0048): the cloud fixer skips a repository when
no check is red, and it did not know what such a line means. Nothing would have said so.

## Decision

1. **A list of its own.** The hourly `Red default branches` run also writes `visitor-issues.json` to the `red-defaults` branch: each issue with its repository and a status.

   | Status | Meaning |
   | --- | --- |
   | `waiting` | the fixer has to look; `again` names a fix that did not help |
   | `fixing` | a pull request is open |
   | `fixed` | it merged after the issue was last seen |
   | `looked` | the fixer found nothing to change: `works`, `needs-owner` or `unclear` |

2. **The fixer that exists does it**: the cloud task "Flisk: fix red default branches", every 6 hours, at most 2 visitor issues a run, after the red checks and Trace groups.
3. **Its knowledge is a file in this repository**, [docs/visitor-issues.md](../visitor-issues.md): how to find the button, how to see the fault, and how to fix each kind. The task reads it in every run, so
   teaching GEL is a pull request here that everybody can read, and not a change in a hidden prompt. The task adds what it learns.
4. **It sees the fault first.** When the live site works, it changes nothing. A fix needs a test that fails without it.
5. **The branch names the issue**: `claude/<repo>-fix-visitor-<id>`. The id comes from analytics and is the same for the same button on the same page. An issue seen again after its fix waits again.
6. **A look without a change is written down** on the branch `visitor-looks`, so the same issue is not looked at four times a day for a week.
7. **Analytics shows the status** next to each issue. The button to copy a request stays only for sites that are not ours.
8. **No text from a visitor.** Each field has to match a fixed shape: known kinds, sites of Flisk, event names, plain words in a path. Private repositories are left out, because the list is public.

## Alternatives

- **Rules without a model.** Rejected: that a button leads nowhere is a rule, where it should lead is not.
- **A cloud task of its own.** Rejected: ADR 0040 cut their number, and this one has the access and the heartbeat.
- **Put the guide in the task's prompt.** Rejected: nobody could review it, and it would be lost with the task.
- **An access key or signed token for analytics.** Not needed: the list has no facts about a person, so no decision in flisk-sh/connectors either.

## Consequences

- From a visitor's trouble to an open fix takes up to about 8 hours: an hour or two for the lists, 6 for the fixer.
- A fix merges by itself when its checks pass, also a change of a page. The guide limits it to small ones and leaves prices, promises and design to the owner.
- It cannot fix "any bug": only what a button or page tells analytics. A button without an event name is not seen.
- Somebody can press a button on purpose and cause a look. It costs one look.
