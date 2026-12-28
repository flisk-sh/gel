# The ledger

**Switched off since 2026-12-28** ([ADR 0121](../docs/adr/0121-the-ledger-is-switched-off.md)). The rest of this page tells how it works when on.

One durable record for each piece of work: who has it, what it waits for, and until when. When a deadline passes it repairs the work, or puts it in the owner's inbox. Why and how: [ADR 0053](../docs/adr/0053-a-ledger-knows-what-every-piece-of-work-waits-for.md). Live at https://gel.flisk.si/ledger, deployed by `.github/workflows/ledger-deploy.yml`.

**To stop it:** `gh variable set GEL_LEDGER_PAUSE -R flisk-sh/gel --body 1`, or turn the workflow `Ledger` off. It then carries out nothing.

| File | What it does |
| --- | --- |
| `kinds.mjs` | The rules: states, causes, and the repairs for each cause |
| `chance.mjs` | Whether a check failed by chance: a download that broke off, and nothing else (docs/adr/0056) |
| `engine.mjs` | Records, events, the one alarm, commands and the inbox. No clock and no network |
| `chats.mjs` | What a pull request tells about the Claude chat behind it |
| `merges.mjs` | What merged or closed, and which checks it did not wait for (docs/adr/0059) |
| `hands.mjs` | Carries out a command on GitHub, after it looked whether it still makes sense |
| `identity.mjs` | Which gel workflow is calling, from the token GitHub signs for each job |
| `tell.mjs` | The job in gel (`.github/workflows/ledger.yml`) that sends events and runs the commands |
| `page.mjs` | The status page. Private work is a number there |
| `signals.mjs` | The way in for what a Claude chat says about itself (docs/adr/0055). Closed while `CHAT_KEY_SHA256` is empty |
| `chat-plugin/` | The Claude plugin that says it. `node ledger/chat-plugin/pack.mjs <file.zip>` makes a new key and packs it in |
| `worker.mjs`, `wrangler.toml` | The Cloudflare Worker and its Durable Object |
| `budget.mjs` | How many storage rows it may read in a day. Over that it rests until midnight UTC, because all sites share the limit |
| `node-store.mjs` | The same storage on Node's SQLite, for tests |

Nothing here imports the rest of gel, so the folder can move to a repository of its own.

- Test: `node --test tests/ledger*.test.mjs`. It replays the five jams of 24 December 2026.
- A new cause is one entry in `REPAIRS`, one line in `expire` or in an event, and one replay in the tests.
- `ACT` in `wrangler.toml` lists the kinds that are repaired. For the others the ledger only writes down what it would do. Timers, runs and chats are on since 25 December 2026.
- Pull requests are only watched, and only those of public repositories. What the merge job says about them is sorted by `pullState` in `kinds.mjs`.
- Claude chats are seen through their open pull requests (docs/adr/0054). A stalled one gets one comment, only in the repositories of `WAKE_IN` and at most ten a day in all (docs/adr/0061). Elsewhere it is only watched. A draft that waits says so in its description, on a line of its own: `Waits for: the owner, to say if it goes live`. It is then in the inbox and not stalled.
- A draft or red pull request that its chat left alone for three hours is stalled, also when the chat works on another one (docs/adr/0057).
- A red pull request is stalled at once when every red check failed by chance. The merge job starts its checks again, once (docs/adr/0056).
- Two rules of the [agent policy](../templates/shared/agent-policy/agent-policy.jsonc) are checked on the page: `CHECKED` in `page.mjs` (docs/adr/0079). The ledger is not told the model of a chat or who writes to whom.
