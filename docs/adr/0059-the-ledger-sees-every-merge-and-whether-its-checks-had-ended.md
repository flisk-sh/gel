# 0059. The ledger sees every merge, and whether its checks had ended

Date: 2026-12-25. Status: accepted, the owner said yes on 2026-12-25, 16:14 UTC. Continues ADR 0053.

## Context

The page learns what happened to a pull request only from the log of a finished merge run. Three things follow, all measured on 25 December:

- **It is late.** 78 merge runs finished that day. Between two of them were 15 minutes in the middle case, 23 in the worst tenth and 36 at most. chat#1187 merged at
  14:21, and the page called it open until 14:57.
- **It misses the short ones.** 278 pull requests merged in the organisation by 16:00. One that opens and merges between two runs is never on the page.
- **Nobody sees a merge that did not wait.** In gel and chat, 38 merged that day. For 7 of them, all in chat, a check was still running or in line. Three did
  not wait for GEL's own guards, the one check chat requires. For chat#1198 the tests turned red 16 seconds after the merge. Nothing shows this today, and nothing says
  how long a repository takes to merge.

## Decision

**1. Ask what merged or closed, not only what the merge job said.** Every run of the Ledger job makes one search: the pull requests of the organisation that merged or closed in
the last six hours. It runs when a merge run asks for its slot, starts and ends, and at each heartbeat. With the token of gel's own job the search only
finds public repositories, so private names can't reach the page.

- A record that is in the list is closed at once. A chat is no longer woken for it.
- A record that is missing from it stays as it is. GitHub's search can be minutes behind, so only what it says counts, never what it leaves out.
- A merge run that looked before the merge and ended after it does not bring the record back.

**2. For each merged one, read its checks once.** Kept: opened, merged, and the checks that ended after the merge, never ended or were red. A check that was skipped
does not count. Neither does a second try that somebody started later (gel#651). A check that the repository requires is named apart from the others.

**3. One table on the page**, for the last seven days, a line for each repository: how many merged, the middle time from opened to merged, and how many did not wait for
their checks, with links.

**It only shows.** It does not block a merge, and it does not change who may pass a rule. The owner decided on 24 December that admins keep that in flisk-cli.

## Alternatives

- **An event from every repository.** At once instead of minutes, but it takes a webhook for the whole organisation, which is new access. The searches need none.
- **A guard that refuses the merge.** That is what required checks are for. First show how often it happens and where.

## What it costs

- One search a run. GitHub allows 30 a minute, and the merge job uses some of them with another token.
- Three reads for each merged pull request: about 900 on a day like this one, spread over all runs. The token of a job has a limit for each hour, so one run reads 50 at
  most and leaves the rest to the next.
- One request more to the ledger's Worker in a run of the job, and a second one when something new merged: about 700 on a busy day. All Workers share one
  limit of 100,000 a day (ADR 0019), and the ledger stops itself at 10,000.

## Tested by

A replay of 25 December: chat#1187 closes at the first look after 14:21, a missing line in the search closes nothing, and it names the 7 merges above and not gel#651.
Run against GitHub before it went live: exactly those 7 of 38, and the same 3 that did not wait for the required check.
