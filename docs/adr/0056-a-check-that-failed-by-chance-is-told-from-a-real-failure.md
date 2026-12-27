# 0056. A check that failed by chance is told from a real failure

Date: 2026-12-25. Status: accepted. The new try was allowed and built on 2026-12-27. Continues ADR 0053.

## Context

flisk-saas-starter#139 was red from 07:33 to 11:18 UTC on 25 December. One of its two smoke tests could not download the installer of Tilt, because
raw.githubusercontent.com answered 503. The GEL guards were then red too, because a check was. Nobody had anything to fix, and the ledger only said "blocked",
which it calls stuck after a day. The merge job still found it red at 11:18:00, and it was merged 22 seconds later, so most likely by hand.

**How often?** From the merge job's logs of 21 to 25 December (386 finished runs), with the head commits of the pull requests:

| Pull requests the merge job saw | 3084 |
| --- | --- |
| Were red at least once | 284 |
| Head commit could be read | 281 |
| Went green later on the same commit, so without a change to the branch | 12, about 4% |

These 12 are an upper limit for failures that a new try settled: a check can also turn green because something outside the branch was repaired. 4 of
them are the Mac build of run-my-agents. Failures that were never tried again, like #139, are not among the 12. The 122 failed jobs of gel itself in those days hold no broken download that turned a
pull request red. So this is **rare**, and only a small rule is worth its upkeep.

**What GEL does already.** The merge job starts the checks again, with an empty commit, when GitHub never started a job, had no machine for it, or stopped it at the
time limit (`retryDue` in `lib/merge-green.mjs`). `pr-findings.mjs` does it for a SonarCloud check that contradicts itself. Nothing looks at a job that ran and
failed on something temporary.

## Decision

`ledger/chance.mjs` reads the failed jobs of a pull request that the merge job left alone because of a red check. It says "by chance" only when it can prove it. **Everything else stays a
real failure**, because the worse mistake is to call a real failure temporary. All of this must hold:

- It is the first try, one step failed, and the log has one error.
- The script of that step only downloads, checks, unpacks and installs. Every address in it is one of five GitHub hosts. A command it does not know, a script of the
  repository, a variable in place of an address, our own sites and localhost are all refused.
- curl spoke last, with a network error, HTTP 429 or HTTP 5xx, and the step ended with curl's own exit code. A 404 is real.
- Every other red check is the same, or is the GEL guards, red only because of these checks, or is the shared last job that only sums up the others
  ("CI passed", since 2026-12-27; known by its script, not by its name, and not when a job was cancelled). A red check of another app, a red commit status, or a cancelled or running check: real.

The ledger then shows the pull request as stalled at once, with the cause `failed by chance` and the step that broke. If GitHub cannot be read, the job's log says so and the
ledger keeps what it knew.

## The new try

**The owner allowed it on 27 December 2026, for all repositories:** GEL may start the checks again, once, after a download that broke off. Real failures stay red.

The merge job does it (`mayRerun` in `lib/merge-green.mjs`), the way it does for jobs GitHub never started: one empty commit, `ci: run the checks again after a failed
download`. This needs no new right. A real re-run of the failed job would need the App to get "Actions: write" in every repository, and it would not start the GEL guards again after the job.

- Only on `claude/*` and GEL's own branches. Never on a pull request that is a draft, on hold, from a fork, for a person, or has changes requested: the merge job leaves those before it looks at a check.
- Never twice in a row: a head commit that itself only started the checks again gets no second one. A new commit of an agent may get one again.
- Not when the commit statuses or a log cannot be read. The merge job then says so and asks again at its next look.
- The merge still waits for every check on the new commit. Nothing is merged because of a rerun alone.
- It writes `rerun` or `real` for each red pull request it looked at, without the step's name, because its log is public. The dry run of the workflow writes the same and changes nothing.
- `GEL_PAUSE` stops it together with the merge job. The ledger still shows the cause, and does nothing itself.

**Amended the same day: a pull request that waits for its required checks only.** flisk-saas-starter#142 was red from 07:38 UTC on exactly the download this ADR began with, and the merge job did
not restart it. A pin bump and a batch of GEL's own files are judged by their required checks ([ADR 0014](0014-pin-bumps-merge-on-the-required-check-alone.md)), and that path did not hand the red
checks on. Now it does, once every check has ended. The same path now also starts checks again that GitHub never started. The autofix writes `--retry 5 --retry-all-errors` into the downloads it pins.

The first run after that said `cannot read why it is red`: the `gh` on GitHub's machines refuses a log with colour codes unless `--allow-escape-sequences` is given, and every job log has them. The merge
job now reads logs with `jobLog()` of `lib/nightly-coverage.mjs`, which already knew this. The ledger does not use `gh` and was never affected.

**What it does not cover.** fleet#307 was red on 27 December because GitHub answered 503 to a download, and one new run settled it. The rule still calls it a real failure: the download
sat in a script of the repository, inside the step that also builds the Worker. The log alone cannot prove that such a step tests nothing. The remedy for that kind is a longer retry in the script itself.

## Alternatives

- **Search the logs for words such as "503" or "timed out".** 35 of gel's 122 failed logs hold such words, most of them in the names of tests that passed.
- **Start every failed check again once.** It hides flaky tests, and 163 of the 281 red pull requests got a new commit after they turned red.
- **Retry inside the workflow** (`curl --retry 5 --retry-all-errors`). It prevents this case altogether and is the better first step for a workflow that downloads. It belongs in each repository.
- **Trust the last words of any log** ("curl: … 503"), whatever the step does. It would cover fleet#307, and also a test that prints such a line.

## Consequences

- It knows one kind of chance. npm, Docker, a flaky test and a lost machine stay "blocked". A new kind needs a real log first, and a test of what it refuses.
- It costs three reads for each red pull request, and up to two for each failed check, at most five of them.
- Tested with the real workflow step of #139 and a log built after GitHub's format, because the real log could not be read here. None of the 122 real failed logs of gel is called temporary.
- Not proven until it runs: that the token of gel's own job may read the logs of other public repositories. If not, the log of the Ledger job says `cannot read why`, and nothing else changes.
