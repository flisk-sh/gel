# 0044. Trace watch turns error groups into reverts and fix-list entries

Date: 2026-12-24. Status: accepted by the owner's decision of the same day (flisk-sh/.github [ADR 0006](https://github.com/flisk-sh/.github/blob/main/docs/adr/0006-the-platform-course-finds-our-bugs.md), decision 5): the fixer is a GEL job, working name Trace watch, not a second bot or product, and no model runs inside it. It reads Traces with the token GitHub signs for the job ([flisk-sh/connectors ADR 0150](https://github.com/flisk-sh/connectors/blob/main/docs/adr/0150-gel-reads-traces-with-a-github-oidc-token.md), accepted 2026-12-24). Extended by [ADR 0048](0048-a-bug-travels-from-traces-to-a-merged-fix-by-itself.md) and [ADR 0081](0081-an-error-from-traces-is-settled-only-when-it-stays-away.md).

## Context

- A Worker's runtime error reaches [flisk-sh/traces](https://github.com/flisk-sh/traces) as a row. Traces now groups rows into error groups: a stable id, first and last seen, a count, the commits it was seen on, a state and the repository ([traces ADR 0001](https://github.com/flisk-sh/traces/tree/main/docs/adr)).
- GEL already has the loop for a live fault: a watch writes a list (`site-watch.json`, [ADR 0026](0026-gel-opens-every-live-site-in-a-browser.md)), `Red default branches` adds it to its own list every hour, a cloud task opens the fix, and the merge job merges it. `scripts/mcp-verify.mjs` already reverts a merged fix that made a live server worse, through GitHub's own revert, with the brakes of `lib/brakes.mjs`.
- A runtime error has no guard that can be run again to prove a fix, so a fix by rule is only safe where there is nothing to diagnose: the error began with a deploy, and undoing the deploy undoes the error. Everything else needs a person or the cloud fixer.
- GEL is public. An error's text is made by a program from something a person may have typed or sent, so it is data that can try to be an instruction.
- The numbers: 117 errors in 14 days over four apps, 49 from the busiest, about 3 a day (ADR 0006). 850 of the 1,057 events were a model call refused at a daily limit, which is not a bug.

## Decision

1. **Trace watch is a GEL job** (`.github/workflows/trace-watch.yml`, `scripts/trace-watch.mjs`, rules in `lib/trace-watch.mjs`), every 6 hours like the site watch, with the same kill switch (`GEL_PAUSE`) and a row in `lib/jobs.mjs`. It adds no model and no key.
2. **It reads groups through one function**, `readGroups()` in `lib/trace-read.mjs`. It asks GitHub for a token for the audience `https://traces.flisk.si` and sends it to `GET /api/groups`; no key or secret exists for this. Without a job token (a run on a laptop) it returns `null`, and the job logs `NO_ACCESS` and publishes nothing. When GitHub or Traces refuses or does not answer, the run fails: a watch that cannot read must not look fine, and an empty file would read as "all fine".
3. **Which groups count.** Kinds `error` and `unexpected` only: `slow`, `capped` and `rerouted` are limits and detours. A group marked `fixing`, `fixed` or `ignored` in Traces is left alone; one marked fixed and seen again comes back as open from Traces. A group whose app has no repository is skipped and named in the log. A group not seen for 3 days is not listed.
4. **A group began with a deploy** when all of these hold, and then the job opens a revert pull request:
   - it is an `error` that is a `TypeError`, `ReferenceError`, `SyntaxError` or `RangeError` with a place in our own code. A status code alone ("a request failed with 502"), a timeout or a provider's message is not something a revert can undo;
   - the group has exactly one commit, and its first sighting is that commit's first sighting: no event before it, and no later commit that kept the error alive. A group whose first sighting is in the first day of what Traces keeps may have begun earlier and is only listed;
   - that commit has **at least 20 events**. The busiest app has about 3 errors a day, so 20 on one commit is more than a week of its normal errors, and a bug on a hot path reaches it in minutes. A rare path stays below it and is listed instead of reverted;
   - the group was seen again in the last 8 hours (it has not stopped);
   - GitHub agrees: the commit is the merge commit of exactly one merged pull request into the default branch, which is not itself a revert and was not reverted before, and the first error came **between 2 minutes before and 45 minutes after the merge**. The deploy runs when the merge lands. Without this window a provider that failed while a deploy happened to be fresh (chat deploys many times a day) would cost an innocent pull request.
5. **The revert is GitHub's own** (`revertPullRequest`), with auto-merge as `mcp-verify` does it, and a comment on the original pull request that holds the facts below. If the revert cannot be made or GitHub does not answer, the group is listed instead.
6. **The brakes.** `GEL_PAUSE`; at most 1 revert opened by a run; no new revert while 2 of this job's reverts are open (`wip`, counted from the job's own history); at most 10 groups looked up on GitHub in a run; `--dry-run` opens nothing.
7. **Everything else is one entry per group** in `trace-watch.json` on the `trace-watch` branch, in the shape of `site-watch.json` (`{ at, repos: { "flisk-sh/chat": ["Trace group <id>: ..."] } }`). `Red default branches` reads it with `--traces`, as it reads `--sites`, and adds the lines to the repository's failing list, so the cloud fixer opens the fix in the right repository. A file older than 24 hours is ignored.
8. **Done.** The same file keeps `groups`: for each group the repository, when it was first listed, last seen, and a status.
   - `done` (stopped after a merge): a listed group not seen for 12 hours, in a repository whose default branch got a commit after the last sighting. Also `done` when Traces marks the group fixed or ignored, and when its revert merged.
   - `quiet`: stopped, and nothing changed in the repository. Not a fix, so it is not claimed as one.
   - Settled groups stay in the file for 14 days.
9. **What is public.** Only **app, repository, route, kind, count, first and last seen, commit and group id**. `facts()` builds a new object from fields that each match a pattern (a 16-hex id, `[a-z][a-z0-9-]*` app, `flisk-sh/...` repository, a route of path characters, a short hex commit, ISO times, integers); a group with an unusable field is refused whole and not quoted, a bad route or repository is replaced. The error sentence, the place, the sample row, the request id and every other field are never copied: they are read once, to test the sentence against the fixed pattern in item 4. The log, the file, the comment and the fix-list line are built from `facts()` only, and a test feeds a group full of instructions through every output. The fix-list line tells the reader that the text is on traces.flisk.si behind the admin sign-in and must not be copied into a pull request.
10. **Error text is data.** Nothing in this job runs, evaluates, links or follows text from a group.

## Options

| Option | Good | Bad |
|---|---|---|
| **A GEL job, revert only when a code error begins at a deploy, list the rest (chosen)** | Reuses the list, the merge job, the token and the brakes; a revert needs no diagnosis; no model | Most groups are only listed, not fixed |
| Revert whenever a group's first commit is new | Simple | Wrong on every provider failure that starts while a deploy is fresh, which is often |
| A model reads the text and writes a fix | Fixes more | Costs money for each error; the text is untrusted input to a model; the owner asked for none |
| An issue per group | A visible record | The GEL App cannot write issues outside gel; a public issue would carry a group (ADR 0034: what waits for the owner is one issue) |
| Publish the sentence so the fixer has more to go on | The fixer starts further ahead | gel is public and an error text can hold what a person typed, or an instruction |
| A second bot | A clear name | A second key with write access everywhere; two jobs editing the same files (ADR 0036) |
| Auto-merge the revert only after a person looks | Safer | Never faster than the error; the owner asked that nobody be asked to merge |

## Consequences

- Whoever can change `trace-watch.yml` on `main` can read the error groups (connectors ADR 0150, Risks). The tests run the whole decision with a fake reader.
- ADR 0040 said "no new workflow". This one is a watch like the site watch and the quota watch, and it is the job ADR 0006 asked for; it is in the job register and `tests/jobs.test.mjs` checks it.
- A revert merges by itself when its checks pass, like an MCP revert. A wrong revert is a pull request away from being put back, and it opens at most one per run (every 6 hours) and waits when two are open. The first live runs should be watched.
- The thresholds (20 events, 45 minutes, 8 hours, 12 hours) are a first guess from 14 days of counts. They are constants in `LIMITS` with the reason beside each, and should be read again after the first weeks.
- Because the cloud fixer's list is read by a model, the lines in it are fixed text built from checked fields. Nobody can put words in it by causing an error.
- `done` can be wrong in one direction: a repository that merged something unrelated while an error stopped by itself. It says "stopped after a merge", not "fixed".
- A group of an app that has no repository in Traces (`src/repos.js`) is never listed. A person adds the line when the app connects.
