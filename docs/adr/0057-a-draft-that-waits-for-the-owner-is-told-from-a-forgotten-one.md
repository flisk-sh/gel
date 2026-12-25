# 0057. A draft that waits for the owner is told from a forgotten one

Date: 2026-12-25. Status: proposed. Continues ADR 0054.

## Context

On 25 December the ledger called chat#1187 stalled. By its rule that was right, but in substance it was wrong: the change was finished at 03:52 UTC and kept as a
draft on purpose, until the owner decides if it goes live. Its description said so in a sentence ("It stays a draft until the owner says yes"), which the ledger can't
read. ADR 0054 has a line for this, `Waits for: the owner`, but only a wake-up tells a chat about it, and wake-ups are not switched on.

The same case showed a second fault, the other way round. The chat of chat#1187 opened chat#1193 at 10:25 and worked on it until 12:19. All that time the
ledger called chat#1187 "moving", because it only asked if the chat shows life anywhere. A draft that really was forgotten would have been hidden as well.

## Decision

**1. One fixed line in the description says it, not a label.** `Waits for: the owner, to say if mail is switched on`

- An agent writes it in the same call that opens the pull request. A label needs a second call, has to exist in every repository, and can't say what for.
- What comes after "the owner" is shown on the page and in the inbox, so the owner sees what they have to say.
- It is read in bold and in a list too. It is not read in a code block, a hidden comment, a quote or the middle of a sentence. Free text is not guessed at.

**2. The line can't be used to hide a stall.**

- It counts only when the branch is in the repository itself, so its author can push there. A stranger's pull request comes from a fork. The link to the chat
  follows the same rule. Dependabot and other bots copy text from others, so theirs is not read. GEL's own is.
- "The owner" does not make a draft silent: it moves it to the owner's inbox.
- It works for drafts only. A red pull request stays the chat's to fix.
- Any other wait ends at the time it names, after a day if it names none, and after a week at most.

**3. Each pull request is judged by its own last sign.** A draft or red one is stalled when its chat did nothing on it for three hours: no push, no comment, and not
newly red. What the chat does elsewhere no longer counts. It is three hours and not the 90 minutes of a silent chat, because a chat does its pull requests one after
another. While the usage limit holds all chats, none counts as left alone.

## Tested

`tests/ledger-chats.test.mjs` replays both pull requests with the times GitHub shows for them:

| 25 December, UTC | before | without the line | with the line |
|---|---|---|---|
| 05:00 | moving | moving | waits for the owner |
| 05:30 | stalled | stalled | waits for the owner |
| 10:45, the chat works on chat#1193 | moving | stalled | waits for the owner |
| 12:15 | moving | stalled | waits for the owner |
| 13:46 | stalled | stalled | waits for the owner |

## Consequences

- Without the line, chat#1187 is still called stalled. Nothing outside can tell it from a forgotten draft. Its chat has to add the line.
- An agent has to know the line before its first draft. Until the instructions of the agents name it, more drafts that wait will be called stalled.
- Nothing new is acted on. Pull requests and chats are still only watched.
