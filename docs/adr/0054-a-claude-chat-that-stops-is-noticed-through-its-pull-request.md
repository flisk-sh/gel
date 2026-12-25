# 0054. A Claude chat that stops is noticed through its pull request

Date: 2026-12-25. Status: proposed. Continues ADR 0053: its sixth jam, and its largest gap.

## Context

Two things stopped work on 25 December, and the ledger saw neither:

- **The usage limit.** All Claude chats of one account share it. Work stopped at 00:48 UTC and went on at 03:10 to 03:15.
- **A single chat that stops** in the middle of its work, with nothing set to continue it.

### What really happened at the limit

Read from the wake-ups that Claude keeps for its chats, for all 18 chats that were cut off that night, in several projects:

- At the moment a chat is cut off, Claude itself sets a wake-up for it, named after the reset time. 17 were delivered, between 03:10:24 and
  03:15:12. The last one was not needed, because something else had started that chat before. This is the setting [Continue threads automatically when usage limits reset](https://code.claude.com/docs/en/claude-projects), on by default.
- Not all stopped at once. The first was cut off at 00:48:24, others only when something started them again, the last at 02:52:35. A wake-up during the limit
  is not lost, but it does nothing before the reset.
- So nobody had to wake these chats, and a repair of ours in those hours would only have failed. What was missing: nobody could see that it was one
  cause, that it would end at 03:10, or whether every chat came back.

### What can be seen without new access

| Signal | Who can read it | Use |
| --- | --- | --- |
| A chat's open pull request: its last push or comment, and what it waits for | The ledger's job, for public repositories | **Used here** |
| The wake-ups Claude sets at the limit, with the exact reset time | Only another Claude chat of the same account | None: that chat is stopped by the same limit |
| How much of the limit is used, and when it resets | Only from inside a Claude chat | The same |
| Whether a chat runs, waits for a permission or failed | Only another Claude chat | The same |

**What this does not see.** When the limit hit, four of the pull requests open in public repositories were drafts that stayed open until the reset. They
belong to 3 chats, and 18 were stopped. A chat with no open pull request, a project's main chat, and work in private repositories stay invisible.

## Decision

The ledger gets two more kinds of record. It takes them from the pull requests it already reads when a merge run ends, and its one alarm does the rest.
There is no new check on a clock.

- **chat.** The pull requests that link to the same chat belong together. The link is only kept as a short hash. A chat *owes* a step while one of its
  pull requests is a draft or is blocked, for example by a red check. Its deadline is 90 minutes after its last push or comment, or after the step came
  up. Passed: `chat stalled`. The repair is one comment on that pull request, a second one 20 minutes later, then the inbox.
- **limit.** When a chat's deadline passes, the ledger first asks if it is alone. If three or more chats owe a step and none has given a sign for an hour,
  that is one cause. One record is opened, and all silent chats wait on it. Nobody is woken.
  - The first new sign from any chat ends it. Claude wakes the others itself, so each gets 30 minutes. Who is still silent after that is woken alone.
  - No sign for 5 hours and 20 minutes: longer than the five-hour limit can last. The ledger tries one chat, once, and then tells the owner. This is what a weekly
    limit looks like, or a setting that was turned off.
- **A chat can say what it waits for**, in the description of its pull request, on a line of its own: `Waits for: the owner`, or
  `Waits for: the release, until 2026-12-26T09:00Z`. Then it is not stalled. The first wake-up tells the chat about this line.

- **The page gives each piece of work one of three states:** moving, waits for the owner, or stalled with nobody on it. A red or unfinished pull request
  is moving only while its chat shows life. One with no known chat is stalled at once, because nobody is on it.

Both kinds are only watched at first, like every kind before them: `ACT` does not name them, so the ledger writes down what it would do.

**The reset time is a guess from outside.** GitHub does not know it. So the ledger never says that the limit was reached, only that it suspects it.

## Tested

`tests/ledger-chats.test.mjs` replays the stop twice:

- **As GitHub showed it:** the four drafts of three chats. One suspicion at 02:20, no wake-up, over after the first push at 03:23. Where the last push is
  not known, the time the pull request was opened stands in for it.
- **With the 17 real cut-off and wake-up times**, as if each chat had an open pull request. No chat is woken. When one of them does not come back, only
  that one is woken, after the others work again.

## What it takes to repair, and to see more

Each of these is the owner's to decide. None is part of this change.

| Decision | What it gives | What it needs |
| --- | --- | --- |
| Let the ledger write the wake-up comments | Stalled chats with a pull request go on by themselves | Its job gets the GEL app's right to comment on pull requests. The app has it already, but this job does not use it today |
| Switch on one plugin in the Claude account | Every cloud chat reports the end of its turn, and a [`StopFailure`](https://code.claude.com/docs/en/hooks) with the reason `rate_limit`. This is the only way found to see chats without a pull request | One switch by hand, and a way for the chats to prove who they are. Not proven in a real project chat (ADR 0053) |
| Wake a chat that has no pull request | The rest of the stalls | A token for a [scheduled task](https://platform.claude.com/docs/en/api/claude-code/routines-fire), made by hand. Each call starts a new chat that passes the message on |
| More usage | Fewer stops | It is paid, so it is not proposed |

Nothing here makes the limit come later. It only shows the stop as one cause and finds who did not come back.

## Consequences

- A chat that thinks for more than 90 minutes without a push would get a comment it does not need. Report mode shows how often that would happen.
- A comment by a person with the same GitHub account counts as a sign of the chat, because the agents use that account.
- Fewer than three visible chats at the limit look like single stalls. A comment then reaches the chat after the reset.
- Reading a pull request costs three calls to GitHub. So only drafts, blocked ones and those on their way are read, not those that wait for the owner.
