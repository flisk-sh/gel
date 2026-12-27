# 0080. When a free limit runs out, apps stay open and the fixer keeps to real bugs

Date: 2026-12-27. Status: accepted.

## Context

All Durable Objects of our Cloudflare account share one free limit: 5 million storage rows read a day. On 2026-12-26 one of our own jobs read them all.
Until midnight UTC every app that keeps something in such an object got the same error.

Two things went wrong after that:

- Some apps answered with a server error where they could have gone on without the storage.
- Trace watch put the error on the fix list once for every app and route: 16 of 35 lines, in 13 apps. A run of the fixer takes four repositories. The run of
  2026-12-27 09:20 UTC spent places on this limit, found nothing to change, and a real bug had to wait for a later turn.

## Decision

1. **Prevent it.** This is in place: the quota watch looks every hour and raises an issue at half of the limit, with the Workers that use most
   ([ADR 0019](0019-the-account-stays-under-the-workers-limit.md)); the ledger rests at its own daily cap.
2. **An app stays open without its storage.**
   - A counter or a log never fails the call it counts. It is tried, and a failure is one line in the log.
   - A public page that can be shown without the storage is shown.
   - What really needs the storage answers 503 with one plain sentence that says to try again later. Never an uncaught error, and never "saved" when it was not.
3. **Trace watch does not list this error.** It is one cause for the whole account and no change in one app removes it. The run says once how many
   groups and apps it was. It knows the error by Cloudflare's own sentence, so an app that logs only "failed with 503" is still listed.

We do not buy a larger limit. That is the owner's standing choice.

## How it is checked

- `tests/account-limit.test.mjs`: the limit takes no place on the list, a real error beside it does.
- `tests/quota-watch.test.mjs`: the alarm at half of the limit.
- Part 2 has no check over all repositories. Each app that falls short gets its own test with the fix, as platform did (its ADR 0020).

## Consequences

- An app that behaves badly during such an outage is no longer reported through this one error. Its "failed with 500" line still is.
- When Cloudflare changes the sentence, the groups come back on the list. That costs turns, but hides nothing.
