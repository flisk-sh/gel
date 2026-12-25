# 0062. An alarm that needs a person reaches that person

Date: 2026-12-25. Status: accepted. Adds to ADR 0019.

## Context

On 25 December a scraper took 58,878 of the account's 100,000 daily Workers requests. The hourly watch saw it: it opened
flisk-sh/gel#664 at 05:32 UTC, when about 17,000 were used. The scraper was stopped at 13:51 UTC, after a mail from Cloudflare.
At 15:44 UTC 93,321 were used.

- The issue had no assignee and mentioned nobody.
- The watch then edited the text every hour. GitHub sends no notification for an edit.
- The fix was a rule in Cloudflare's dashboard. No scheduled task can reach it, so nobody else would have acted either.

## Decision

1. On a day that will end over the limit, the quota watch mentions the owner in a comment on its issue, at most twice: when the pace
   first passes the limit, and when 85,000 requests are used. The comment says at what time they run out.
2. A jump of one Worker or a missing list on a day with room stays an issue without a mention. Most of those an agent can fix.
3. A new watch whose fix needs the owner does the same: one comment with a mention when it starts, and not only an edited text.

## Alternatives

- **An hourly comment.** Rejected: seven mentions before noon teach a person to ignore them.
- **GEL sets the firewall rule itself.** It would need a token that can change the firewall of the live sites, and the rule that worked
  needed a look at live traffic. The owner can still choose this; it is a new right, so it needs their yes. (The owner said yes the same day:
  [ADR 0063](0063-the-gate-challenges-a-site-whose-traffic-jumps.md).)
- **The task that fixes red branches takes the alarm.** It runs every six hours and has no access to the dashboard.
- **The paid Workers plan.** It ends the limit for 5 dollars a month at least. The owner decided to stay on the free plan (ADR 0019).

## Consequences

- With this rule the first comment would have come at 05:32 UTC on 25 December, more than eight hours before the fix.
- It depends on the owner reading GitHub notifications.
- The estimate uses the last three full hours, so for up to three hours after a fix it is too early.
