# 0053. A ledger knows what every piece of work waits for, and repairs it

Date: 2026-12-25. Status: accepted by the owner on 2026-12-25, who also chose to deploy it.

## Context

On 2026-12-24 (UTC) work stopped five times in one evening, and each time a person found out by looking:

1. **A dead timer.** The heartbeat that starts the merge job no longer started it (#648).
2. **A hung run** kept the only slot of the merge job, and everything behind it waited.
3. **A waiting run was pushed out** by a newer one that did less work. Its work was lost without an error (#652).
4. **A conversation moved** to another project, and its scheduled check stayed behind.
5. **An approval link expired** before the owner saw it.

They look different and have one cause: nobody holds the fact "this is waiting for that, until then". GitHub knows runs, Claude knows
conversations, the owner knows approvals, and none of them knows what should have happened and did not. A job that looks at everything every few
minutes would only guess that again each time. It cannot see work that disappeared, because nothing is left to look at.

## Decision

Build a small control plane, **the ledger**. It keeps one durable record for each piece of work and acts on events.

```
 GitHub ───────signed job token────────▶ ┌────────────────────────────┐ ──▶ commands ──▶ GitHub (cancel, start, comment)
 Claude Code ──────────hooks───────────▶ │ ledger: records, deadlines,│ ──▶ wake       ──▶ the thread's pull request
 the owner ───────────answers──────────▶ │ repairs, audit, inbox      │ ──▶ inbox      ──▶ the owner
                                         └────────────────────────────┘
                                             ▲ one alarm: the earliest deadline
```

### Records

A record has a kind, a state, an owner, what it waits for, a deadline, and a version. Every state that is not an end has a deadline. This is a rule
of the engine, not a habit: a transition that names no deadline is refused.

| Kind | States | What must happen before the deadline |
| --- | --- | --- |
| timer | armed, late | It fires again |
| run | waiting, running, done, lost | It gets the slot; it finishes |
| pull request | moving, queued, blocked, draft, owner, closed | It merges, gets its turn, or its author fixes it. `owner`: only a person can settle it, with no limit |
| deploy | started, live, failed | The site answers with the new version |
| thread | working, waiting, moved, done | The turn ends; what it waits for arrives |
| check | armed, orphaned, done | It fires, or its new conversation makes it again |
| approval | asked, renewing, expired, answered | The owner answers while the link still works |

- **A lease is for a running turn only.** A cloud conversation has no process between turns, so silence there is normal. Between turns a thread
  must wait for something named in the ledger. A thread that stops with nothing named is stuck at once, with no need to wait for a timeout.
- **Runs in one slot know each other.** A run that is cancelled before it ever ran did not do its work. If the run that took its place does
  less, the record is `lost`, not `done`.

### Events in, one timer

Every change comes from an event, and an event that arrives twice counts once (its delivery id is the key). There is one alarm, set to the earliest
deadline of any record. When it fires, it handles that record and sets the next one. It never searches for work.

### Repairs

Each cause has one list of repairs, tried in order, and each one is safe to repeat.

| Cause | Repair | When it does not help |
| --- | --- | --- |
| Timer late | Start it again | Inbox |
| Run holds the slot too long | Cancel, then force cancel | Inbox |
| Run waits in line too long | Look at it again: an event was probably lost | Inbox |
| Run lost in line | Start a full run. Lost three times in a row: stop | Inbox |
| Thread's turn has no sign of life | Wake it | Inbox |
| Thread stopped with nothing to wait for, or what it waited for did not come | Wake it | Inbox |
| Scheduled check did not run | Wake its thread | Inbox |
| Conversation moved | Wake it at its new place, with the list of checks to make again | Inbox |
| Approval link about to expire | Ask the thread for a new link | Inbox, marked expired, with where to make a new one |

- **A command has a key** (record, version, cause, attempt). The same key is carried out once.
- **It looks again before it acts.** A command carries what must still be true ("this run is still in progress"). If it is not, the
  command ends as `not needed`. So a missed event costs one read, not a wrong action.
- **Done means the event came, not that the call succeeded.** A start that GitHub accepted but never ran expires like anything else.
- Backoff doubles from 2 minutes. After the last attempt the record goes to the dead-letter list, which is a line in the inbox. The repairs
  start again a day later, so nothing is given up for ever.
- No repair merges, approves, deletes or bypasses a rule. The merge job keeps every rule it has.

### Waiting for the owner is a state

An approval is a record like any other, with a link and the time the link stops working. The inbox shows only what the owner can do now: one line, one
link that works, and what happens if they do nothing. An expired link is never shown as if it worked.

### Who watches the ledger

It runs on Cloudflare, and what it watches runs on GitHub and Claude. The ledger answers `/health` with the time of its last event and of its
oldest overdue deadline. The schedule watchdog in gel reads that (`scripts/ledger-health.mjs`), and raises an issue when it is silent or its inbox is not empty. The ledger in turn has a timer record for that
watchdog. Each notices when the other stops. Both stopping together needs GitHub and Cloudflare to fail together.

### Where it runs, and where the code lives

One Cloudflare Worker and one SQLite-backed Durable Object, on the free plan. The engine is plain JavaScript over a small storage interface, so
the same code runs in tests on Node's SQLite. The code lives in **gel**, in `ledger/`, and imports nothing from the rest of gel. Gel already has the
tests, the rules for repairs and the owner's list, and the first repairs are about gel's own jobs. It moves to a repository of its own when a second
product needs it; the folder can be lifted out as it is.

## What was tested first

**Can Claude Code hooks in cloud conversations send events to us? Yes, through a plugin, with one part unproven.**

- A project's cloud threads do not run hooks from a repository's `.claude/settings.json` (Claude Code documentation).
- Plugins switched on for the account are loaded there, and a plugin can carry hooks. In such a container a test plugin's hooks for session start,
  prompt, failure and end ran, a hook sent its JSON over HTTP, and a call from inside a hook to one of our sites was answered.
- Not proven: a plugin switched on in the account, in a real project thread. That needs the owner to switch one on.

**Can a service wake one given thread? Not directly, in a way a service should use.**

- A scheduled task can be started by a call from outside, with a token of its own. The [reference](https://platform.claude.com/docs/en/api/claude-code/routines-fire)
  says: "Each successful request creates a new session. There is no idempotency key." It allows 30 calls an hour for a task, and is marked experimental.
- A scheduled task can be tied to an existing thread: the [guide](https://code.claude.com/docs/en/routines) says that in a project "a run can continue a
  thread rather than start a new session". It says this about runs in general. Nowhere does it say that a call from outside does so, and the
  reference says the opposite. So we do not build on it. One test settles it, and that test needs a token.
- That token is made by hand, once: the reference says "There is no public API for token management".
- `claude -p … --cloud <id>` puts a message into an existing conversation, but needs a person's own sign-in on the machine. We do not store that.
- **What works today:** a thread that watches a pull request wakes when a comment arrives on it, within seconds. We saw it several times that
  evening. So the ledger wakes a thread with a comment on its pull request.
- **For a thread without a pull request** there is a second way, not tried yet: the call starts one short conversation whose only job is to pass the message
  on to the thread, with the tool conversations have for that. It costs a little of the plan each time. Until then such a thread goes to the inbox, with a link.

## Where this differs from the first proposal

- **"Timers never discover work" cannot be fully true.** A job that reports can fail, and GitHub does not send a [failed webhook](https://docs.github.com/en/webhooks/using-webhooks/handling-failed-webhook-deliveries) again by itself. If the event that says "this exists" is lost, there
  is no record and no deadline. So every job that talks
  to the ledger also reports what GitHub shows now for the watched jobs. A run that should have been announced and was not is counted as a fault on
  the status page.
- **Not every thread gets heartbeats,** for the reason under Records.
- **One object, not one per record.** The jams are about records that affect each other: a run and the run that pushed it out. In one object that
  is one transaction. The load is thousands of events a day, not millions.
- **Not every GitHub event.** Check events for some 130 repositories would eat the request limit the whole account shares (100,000 a day,
  ADR 0019). The ledger takes what a job reports: runs, pull requests and deploys. It refuses more than 10,000 requests a day.

## Alternatives

| | For | Against |
| --- | --- | --- |
| **Durable Object with our own engine** (chosen) | Free; storage, transaction and alarm in one place; no server | We write the state machines and keep them right |
| **Cloudflare Workflows** | Free; durable steps, retries, waits for events | One instance is one script with a fixed order. Our records affect each other and get events in any order, so the shared state would need a Durable Object as well. 100 instances at once on the free plan; finished ones are kept 3 days, too short for an audit log |
| **Temporal** | The strongest engine for this: history, timers, signals | Needs our own workers running all the time. Self-hosted also needs a database and servers. The cloud version bills per action. The owner does not pay for services (ADR 0015) |
| **A scheduled job that looks at everything** | Little code | Cannot see work that disappeared, is late by design, and GitHub skips schedules. This is what failed |
| **GitHub issues or a branch as the store** | No new service | No transaction, no timer, and it stops together with what it watches |
| **A repository of its own now** | Cleaner line between the two | Needs the owner, and a second set of checks and releases, before the idea is proven |

This changes one line of ADR 0031, which rejected a second system with a token that can start workflows. There the second system was a timer
that did the same as the first. The ledger knows things GitHub does not, and its token is limited to one repository's Actions.

## How we know it works

The five jams above are the acceptance tests. Each is replayed as the events that really came, with the clock moved by hand. Each must be noticed and
then repaired or put in the inbox, with nobody asking. A sixth test replays a normal evening and must end with no repair and an empty inbox.

## Steps

1. The watch on the merge job (ADR 0052). It needs nothing new and stays as the ledger's backup.
2. The ledger with timers, runs, checks and approvals, the five tests, the inbox and a status page. In `ledger/` (`tests/ledger.test.mjs`). Pull requests and deploys
   come with steps 5 and 6. Tried on Cloudflare's local runtime: a deadline that passed while the Worker was stopped was handled after the restart.
3. Deployed at gel.flisk.si/ledger in report mode, with events from gel's own workflows (`ledger.yml`). They prove who they are with the token GitHub signs for each job, as the trace watch does, so
   there is no key to keep.
4. Repairs switched on for timers and runs on 25 December 2026 (`ACT` in `ledger/wrangler.toml`), after report mode had shown three false alarms, each
   was fixed with a test, and an hour of real events went by without one.
5. Pull requests of the other repositories, watched only (`tests/ledger-pulls.test.mjs`). `ledger.yml` reads what the merge job wrote in its log about each
   one, so the merge job is not changed and GitHub is not searched a second time. What only the owner can settle is in the inbox as waiting. It is
   not stuck and raises no alarm. Private repositories are left out before anything is sent, until the full view is behind the Flisk sign-in.
6. Repairs for pull requests, private repositories, deploys, and conversations.

## What it needs, and what already covers it

The owner does not click through settings for this. Each need was checked against what Flisk already runs.

| Need | Covered by | Left for the owner |
| --- | --- | --- |
| Deploy the Worker | The token gel's site deploys with. The rotator in flisk-sh/secrets makes and renews it, and it may write Workers on flisk.si | A yes |
| Events from gel | The token GitHub signs for each job, as in the trace watch. No key | Nothing |
| Pull requests of other repositories | The merge job reads them on every run and writes what it found in its log. No webhook | Nothing |
| Start and cancel runs in gel | The GEL app. Every beat of the heartbeat hands the ledger a token that works for one hour and for gel only. The ledger uses it to ask gel for a run of the job that carries out commands | Included in the yes |
| Wake a thread | A comment on its pull request, by gel's own job | Nothing |
| See conversations directly | Nothing we have. The account has no plugin, and only its owner can switch one on | One step, and only for this |

- **To stop it:** set the repository variable `GEL_LEDGER_PAUSE` to `1`, or turn the workflow `Ledger` off. No repair is carried out from that moment, and the
  ledger goes on watching what it still hears.
- **GitHub starts `ledger.yml` by itself** when a run of the merge job, the heartbeat or the schedule watchdog starts or ends, also for a run that is cancelled
  before it ran. The exception is a run that a job started with its own token, and that is how the heartbeat starts everything. The first two hours in
  report mode showed it: the ledger called two healthy jobs late. So each beat starts `ledger.yml` as well, and that job always reports what GitHub shows
  now, before it takes commands. A deadline that passes without news therefore leads to a look first, and to a repair only if the look confirms it.
- **At most one `ledger.yml` run waits for each kind of event** (since 26 December 2026). Each run used to wait for a machine of its own, and when
  machines were short 34 of them stood in line in front of deploys and required checks. A newer run now takes the place of the one in line, which is safe
  because each run reports what GitHub shows now. The price: when the run for a finished merge job is replaced, its pull requests are read at the next beat,
  and the count of missed events on the status page can rise when machines are short.
- **The token for one hour** is enough because a missed beat is noticed after 25 minutes, while the last token still works. The app's own key never
  leaves GitHub. The price: this token may write to branches in gel, because the app has no narrower right that can start a job. `main` stays protected.
- **No question walks through a whole table** (since 26 December 2026). Every Durable Object of the account shares 5 million rows read a day. Ended records
  stay for 90 days, and each event looked through all of them, plus five clean-ups over whole tables. So one request read about 800 rows on
  25 December and 4,800 a day later, and that day the ledger alone used up the 5 million. Now each question has an index and the clean-up runs once a day.
  `tests/ledger-reads.test.mjs` reads SQLite's own plan for each question and fails on one that walks. The price: a change writes a few more rows,
  against about 20,000 a day of the 100,000 allowed.
- **A share of its own** (`ledger/budget.mjs`). An index can be missing again, so the ledger counts the rows each question reads and stops at 1.5 million a day,
  under a third of what the account may read; a normal day is about 500,000. It then takes no event and repairs nothing until midnight UTC. The page and `/health`, which anyone may open, stop
  at 1 million. The job that sends events turns red and the watchdog raises its issue, so nobody has to notice the silence.
- **An organisation webhook** would be faster for other repositories. It needs a right the app does not have, so it waits until the slower way proves too slow.

So steps 3 to 5 and most of step 6 need one yes. Seeing conversations directly needs one more step, which can come later or never.

## Consequences

- There is one place that answers "what is stuck, since when, and who has it".
- It is a new service to keep alive, and the rules can be wrong. A wrong rule restarts something that was fine, or fills the inbox. So each kind starts in
  report mode, where it writes down what it would do.
- The status page is public only for public repositories. Private work is a count there, without names.
- Until conversations are visible, a thread that stops without a pull request is not noticed. That is the largest gap left.
- **A sixth jam to cover once conversations are visible:** the account's usage limit. When it is reached, many conversations fall silent at the same
  moment. That is one cause, not many. The ledger must keep one record for the limit, with its reset time as the deadline, let every silent conversation
  wait on that record, and wake them after the reset. Trying each one again before that only fails, and uses up its attempts. ADR 0054 covers what can be
  seen of this without new access, and corrects one point: Claude wakes its chats itself after the reset.
