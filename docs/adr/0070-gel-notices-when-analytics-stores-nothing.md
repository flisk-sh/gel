# 0070. GEL notices when Flisk Analytics stores nothing

Date: 2026-12-26. Status: accepted. Adds to [ADR 0064](0064-gel-fixes-what-visitors-run-into.md) and [ADR 0026](0026-gel-opens-every-live-site-in-a-browser.md).

## Context

On December 26, 2026 a change to analytics wrote 21 text fields to each record. Analytics Engine takes 20 and drops the whole record. From 01:05 UTC no visit, click or event was stored on any
Flisk site. Every page and `/health` answered 200, the tests were green, and the site watch blocks our own analytics so that it is not counted as a visitor. Somebody found it by chance about 11 hours later.

A status code says that a service answers, not that it does its work. The sign here is a time that stops moving.

## Decision

1. **Analytics says when it last stored something.** `GET /api/issues` has `lastStored`: the hour of the newest visit, click or event over all of Flisk's own sites together, with no site, page or person
   ([analytics ADR 0012](https://github.com/flisk-sh/analytics/blob/main/docs/adr/0012-issues-are-shown-first-and-go-to-gel.md)). It comes from the query that was made anyway.
2. **The hourly `Red default branches` run reads it** in the answer it already asks for. No new job and no new request.
3. **More than 18 hours is an alarm.** We counted page views by the hour on all 46 sites that had any, from November 26 to December 26, 2026 (UTC):

   | Hours in a row with no page view | When |
   | --- | --- |
   | 14 | December 2, 15:00 to December 3, 05:00 |
   | 13 | December 12, 21:00 to December 13, 10:00, a Saturday night |
   | 6 | December 12, 04:00 to 10:00 |
   | 4 or fewer | all others |

   The first may have been a fault: it began suddenly on a busy afternoon, and we found no cause. We cannot tell, so it counts as quiet. 14 empty hours can be almost 16 between two visits, and
   `lastStored` can be two hours behind (it is kept for one hour and gives only the hour). In the worst case of the month it would have been 17 hours old.
4. **It is an entry of `visitor-issues.json`,** the first one: kind `nothing_stored`, repository flisk-sh/analytics. The cloud task that fixes visitor issues follows
   [docs/visitor-issues.md](../visitor-issues.md), so a section there teaches it what to do, and its instructions do not change.
5. **A fix or a look rests it for 6 hours,** not until "a visitor meets it again": in a silence nobody does. Each silence has an id of its own.
6. **No alarm on doubt.** When analytics does not answer, or its answer has no such time, there is no entry.

## Alternatives

- **A line in `red-defaults.json`, as the site watch adds.** Rejected: the cloud task skips a repository when none of its checks is red, and here all are green.
- **12 hours.** Rejected: it would have raised a false alarm twice in the month.
- **Compare with the usual number of visits at this hour.** It would see a silence in the daytime within a few hours. Rejected for now: the month had hours with 20 page views and whole days with 10, so there is no
  usual number yet, and the public answer would have to say how busy we are.
- **Send a test visit every hour and look for it.** The fastest and surest. Rejected for now: it costs a request and a read each time, and needs a site of its own so that it counts nowhere. It is the next
  step if a silence is found too late again.
- **Check after each deploy of analytics.** It would have caught this one within minutes, but not a fault that starts without a deploy. It can be added in flisk-sh/analytics.

## Consequences

- **It is slow.** The fault of December 26 would have been on the list at 19:50 UTC, later than the person who found it. It sets a limit for a silence that nobody notices.
- Since December 13 no quiet time was longer than 4 hours. If that holds for a month, lower `SILENT_HOURS`; the test with the quiet nights says what must stay silent.
- From the list to a fix it takes up to 6 hours more, and longer when the cloud task cannot run.
- It sees a stop of everything. One site that stops while others go on is not seen.
