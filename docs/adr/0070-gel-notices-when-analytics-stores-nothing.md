# 0070. GEL notices when Flisk Analytics stores nothing

Date: 2026-12-26. Status: accepted. Adds to [ADR 0064](0064-gel-fixes-what-visitors-run-into.md) and [ADR 0026](0026-gel-opens-every-live-site-in-a-browser.md).

## Context

On December 26, 2026 a change to analytics wrote 21 text fields to each record. Analytics Engine takes 20 and drops the whole record. From 01:05 UTC no visit, click or event was stored on any
Flisk site. Every page and `/health` answered 200, the tests were green, and the site watch blocks our own analytics so that it is not counted as a visitor. Somebody found it by chance about 11 hours later.

A status code says that a service answers, not that it does its work. The sign here is a time that stops moving.

## Decision

1. **Analytics says when it last stored something.** `GET /api/issues` has `lastStored`: the hour of the newest visit, click or event over all of Flisk's own sites together, with no site, page or person, and `quietHours`,
   the longest time between two of them in the last 7 days
   ([analytics ADR 0012](https://github.com/flisk-sh/analytics/blob/main/docs/adr/0012-issues-are-shown-first-and-go-to-gel.md)). Both come from the query that was made anyway.
2. **The hourly `Red default branches` run reads it** in the answer it already asks for. No new job and no new request.
3. **It is an alarm after twice the longest quiet time of the 7 days before, plus 2 hours, but at least 10 and at most 18 hours.** The 2 hours are how far `lastStored` can be behind: it is kept for one
   hour and gives only the hour. We counted page views by the hour on all 46 sites that had any, from November 26 to December 26, 2026 (UTC). These are all the times when 5 hours or more
   lay between two hours with a view:

   | Last view | Hours to the next | Longest in the 7 days before | Alarm after | Result |
   | --- | --- | --- | --- | --- |
   | November 27, 06:00 | 5 | 3 | 10 | none |
   | November 28, 03:00 | 5 | 5 | 12 | none |
   | December 2, 14:00 | 15 | 5 | 12 | alarm |
   | December 10, 23:00 | 5 | 4 | 10 | none |
   | December 12, 03:00 | 7 | 5 | 12 | none |
   | December 12, 20:00, a Saturday night in a week with few visitors | 14 | 7 | 16 | none |
   | December 16, 01:00 | 5 | 14 | 18 | none |
   | December 26, 00:00, the fault above | not over when we counted | 4 | 10 | alarm |

   December 2 may have been a fault too: it began suddenly on a busy afternoon. We found no cause. If it was none, it is the one false alarm of the month, and it costs one look.
4. **It is an entry of `visitor-issues.json`,** the first one: kind `nothing_stored`, repository flisk-sh/analytics. The cloud task that fixes visitor issues follows
   [docs/visitor-issues.md](../visitor-issues.md), so a section there teaches it what to do, and its instructions do not change.
5. **A fix or a look rests it for 6 hours,** not until "a visitor meets it again": in a silence nobody does. Each silence has an id of its own.
6. **No alarm on doubt.** When analytics does not answer, or its answer has no such time, there is no entry.

## Alternatives

- **A line in `red-defaults.json`, as the site watch adds.** Rejected: the cloud task skips a repository when none of its checks is red, and here all are green.
- **One fixed number.** Rejected: to keep still on December 12 it has to be 16 hours or more, and the fault of December 26 was found by chance after 11.
- **Compare with the usual number of visits at this hour.** It would see a silence in the daytime within a few hours. Rejected for now: the month had hours with 20 page views and whole days with 12, so there is no
  usual number yet, and the public answer would have to say how busy we are.
- **Send a test visit every hour and look for it.** The fastest and surest. Rejected for now: it costs a request and a read each time, and needs a site of its own so that it counts nowhere. It is the next
  step if a silence is found too late again.
- **Check after each deploy of analytics.** It would have caught this one within minutes, but not a fault that starts without a deploy. It can be added in flisk-sh/analytics.

## Consequences

- The fault of December 26 would have been on the list at 11:50 UTC, about when it was found by chance. It sets a limit for a silence that nobody notices, and it is not fast.
- After an outage the limit is up to 18 hours for 7 days, because the outage itself was the longest quiet time.
- From the list to a fix it takes up to 6 hours more, and longer when the cloud task cannot run.
- It sees a stop of everything. One site that stops while others go on is not seen.
