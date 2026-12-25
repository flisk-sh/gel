# 0055. A Claude chat tells the ledger its own state

- Status: accepted for a trial with one chat. The owner said yes on 2026-12-25, 12:13 UTC
- Date: 2026-12-25

## Context

ADR 0054 sees a chat through its open pull request in a public repository. At the usage limit of 25 December that was 3 of 18 chats. A chat about
private work, a chat with no pull request and the main chat of a project are not seen. The limit itself is only a suspicion, after more than an hour.

Free ways to see them, checked against Claude Code's documentation on 2026-12-25:

| Way | Why (not) |
| --- | --- |
| **A plugin in the owner's Claude account** | Chosen. Account plugins load in cloud chats and in a project's cloud threads, and their hooks load in Claude Code. |
| Hooks in each repository | A project's cloud threads don't run them. |
| Claude Code's telemetry | It always carries the account's email address when it has one. |
| Hooks written by the setup script of the environment | Documented for `CLAUDE.md` only. |
| A chat that lists the others on a timer | A recurring check. It also stops at the limit itself. |

## Decision

**The plugin** (`ledger/chat-plugin/`) runs a small script when a turn begins, after a tool, and when a turn ends or is cut off. It sends five fields:

| Field | Meaning |
| --- | --- |
| `v` | version of the format, `1` |
| `chat` | a keyed hash of the chat's id |
| `state` | `working`, `beat` (at most one in ten minutes), `asked`, `rests` or `stopped` |
| `cause` | for `stopped`, one word from a fixed list, such as `rate_limit` |
| `at` | time |

No text, title, file, branch, repository or email. Claude Code's ready-made "http" hook would send all of that, so the plugin doesn't use it.

**The way in** is `POST /ledger/v1/signals` (`ledger/signals.mjs`).

- **The key** is 32 random bytes and lies only in the packed plugin. The ledger has its SHA-256, in `wrangler.toml`. A hash of a random key is safe
  in public, so no new secret is stored anywhere. To revoke the key, empty that line and deploy. An empty line closes the way in.
- A signal with any other field, or older than ten minutes, is refused. For each chat only a newer signal counts, so sending one again does nothing.
- Signals have their own budget, 5,000 a day. A flood ends there, and the jobs in gel are still heard.
- The script gives up after two seconds and never fails, so a ledger that is down doesn't disturb a chat.

**What the ledger makes of it.** No sign for 30 minutes in a turn: stalled. `stopped` with `rate_limit`: the limit is known at once. It is over at the
first answer Claude gives, and who is silent 30 minutes later is stalled. `asked` waits for the owner until a new turn begins. `rests` is over or idle,
which the signal can't tell, so it is never called stalled. The public page shows these chats as numbers only.

## Tests

`tests/ledger-signals.test.mjs`: wrong keys, unknown fields, repeats, old and overtaken signals, a flood, the limit of 25 December, and the plugin
with the ledger down, broken and not answering. Apart from that, the real Claude Code 2.1.358 ran with the plugin against an imitation of Claude's API: a normal
turn gave `working`, `beat`, `rests`, and one refused with the limit's error gave `working`, `stopped`.

## Consequences

- Gel's own guard `directory-policy` stops a plugin that sends data until a person approves it. The owner did, for this plugin alone, so
  `ledger/chat-plugin/` is in the guard's `skip` list. The plugin is private and not for the directory.
- In the trial a chat sends only when the file `.chat-signals-on` is in its home folder. All other chats stay silent.
- Not proven until one live try: that the hooks run in a project's cloud threads and main chat, and that the real limit ends a turn as the imitation did.
- The ledger can show such a chat, not wake it. It reaches a chat only through a pull request.
- Every chat can read the key in the plugin. With it one can send false states, but not read or start anything.
- The page can't say which chat is stalled. That needs the chat's id, and a page behind the Flisk sign-in.
- Chats that are open already when the plugin is added are not covered, and a run that exits right after an error can lose its last signal.
