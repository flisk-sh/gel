# 0061. The ledger wakes a stalled chat with one comment

Date: 2026-12-25. Status: accepted for gel and chat, one comment for each stall. The owner said yes on 2026-12-25, 16:14 UTC. Continues ADR 0054.

## Context

The ledger finds a chat that stopped, and then does nothing. Somebody has to read the page and write to the chat. That is the work it was built to take away.

A comment on a pull request reaches the chat that watches it. Seen on gel#642: GEL commented at 22:28:20, and the chat had it two seconds later. The rules for when to
wake, and the code that writes the comment, exist and are tested with replays (ADR 0053, 0054). They are switched off.

Two things were wrong before and are repaired: a draft that waits on purpose was called stalled, and a forgotten one was hidden by its chat's other work (ADR 0057).

## Decision

Switch it on in gel and chat only. Any other repository needs a new yes. Most agent work is there, and their pull requests are read first.

- One comment on the stalled pull request. If the chat is still silent 20 minutes later, it goes to the owner's inbox. The same stall never gets a second one.
- Just before it writes, it reads the pull request again. It writes nothing when that is closed, comes from a fork, says what it waits for, or had a push or a comment
  since the verdict.
- At most 10 comments a day in all. Past that it stops and says so in the inbox: so many stalls have one cause, and more comments don't cure it.
- While the usage limit is suspected it writes to nobody, as ADR 0054 says.
- The comment names the pull request and how to say that it waits. It says who wrote it. It gives no other order, so a wrong one costs one short turn.

**Before it goes further:** a week in which no more than one wake-up in ten was wrong. Wrong means: the chat was at work, or waited on purpose.

**The key it needs.** The GEL app may comment already. The Ledger job gets a token for one hour, for pull requests only, and only for these two repositories. It
cannot push, merge or change a setting.

**To stop it:** take `chat` out of `ACT`, or set `GEL_LEDGER_PAUSE` to `1`.

## Alternatives

- **Tell the owner instead.** That is today, and it makes the owner the messenger.
- **Start a new chat for the work.** It lacks everything the old one knew, and two chats may then work on one branch.

## Consequences

- It reaches only a chat that watches its pull request and still can run. The others end in the inbox.
- A comment from outside could be made to look like this one. So it only asks the chat to go on with its own task, and says nothing a chat should obey from a stranger.
- It wakes chats, so it uses some of the usage they share. The limit for a day keeps that small.
