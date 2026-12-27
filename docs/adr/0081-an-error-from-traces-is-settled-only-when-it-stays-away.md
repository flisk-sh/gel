# 0081. An error from Traces is settled only when it stays away

Date: 2026-12-27. Status: accepted by the owner, who asked that GEL takes errors from Traces and fixes them by itself. Extends [ADR 0044](0044-trace-watch-turns-error-groups-into-reverts-and-fix-list-entries.md) and [ADR 0048](0048-a-bug-travels-from-traces-to-a-merged-fix-by-itself.md), whose path stays. It replaces point 5 of 0048 (when a group is done) and point 8 of 0044.

## Context

The path from an error to a merged fix exists since 2026-12-24 and one bug went the whole way. We counted what it did in its first three days (`trace-watch.json`, 2026-12-27 07:00 UTC):

| Of 78 groups | |
| --- | --- |
| waiting on the list | 35 |
| "done" because a fix for the group was merged | **1** |
| "done" because the error went quiet and something, anything, was merged in the repository | 42 |

And we read the fixer's run of 09:20 UTC that day. It took 89 seconds:

- It looked at 7 groups in 3 repositories and changed nothing, for good reasons: most were the storage limit of the day before. It wrote the reasons in its last lines and nowhere else. The groups stayed on the list, and the next runs would look at them again.
- It saw that a group of Voto was a real bug, and left it: its four places were taken.

So the path could not learn from a look, could not tell a bug from a busy service, and could not say how many errors it fixed.

## Decision

1. **A look is written down.** When the fixer changes nothing it writes `<group id>.json` to the branch `trace-looks`: a time and one of five words. The group then rests.

   | Verdict | Rests |
   | --- | --- |
   | `repaired`: a merged change already did it | until the error is seen again |
   | `outside`: a provider or a used-up free limit | 14 days, or until it is twice as frequent and 20 events more |
   | `needs-owner`: the fix is a choice for the owner | the same, and one issue in gel names it, which the morning list shows |
   | `unclear`: tried, not seen | 3 days |
   | `same`: another group has the same cause | it follows the fix or the look of that group |

   The reason stays in the run: the branch is public, and a reason could carry an error's text.
2. **What our own code threw goes first**, in a repository and among them. A fixed pattern knows the words JavaScript itself uses (`TypeError`, `URI malformed`, `is not a function`). Only yes or no leaves the job. It cannot starve the rest, because each of these groups is fixed or rests after one look.
3. **"Fixed" is proven.** After the merge a group is `checking`. It is done when the error stayed away for three times its usual pause, at least a day and at most a week, counted from an hour after the merge, when the new version is live. A revert has to prove itself in the same way.
4. **An error that comes back is on the list again, with the pull request that did not help.** The fixer reads that one first and looks for another cause.
5. **The numbers are honest.** Each run logs, and `score` in the file holds, how many groups are fixed and proven, being checked, waiting, come back, looked at, and stopped without a fix of ours. The last are never counted as fixed.
6. **The fixer's instructions are a file in gel**, [docs/trace-groups.md](../trace-groups.md), as for visitor issues ([ADR 0064](0064-gel-fixes-what-visitors-run-into.md)), and no longer a hidden prompt.
7. **A person merges every change to that file.** gel is public and merges green pull requests by itself. The fixer works alone and may push to every repository, so whoever changes its instructions steers it. The merge job skips a pull request that touches the file or its test (`GUIDE_PATHS`), and the test is red when that rule is taken out. The guide of the visitor issues steers the same fixer, so the rule now covers `docs/visitor-issues.md` too.
8. **A limit that Traces names is not listed**: a group whose `cause` is of the type `limit`.
9. **A fix from any branch counts, with the same proof** (added later that day). People and other threads fix errors on branches of their own name, and those groups stayed on the list. A `repaired` look may carry `pr`, the address of the pull request. When GitHub says that it is merged in one of our repositories, the group is `checking` and then done like a fix of the fixer, or it comes back. A pull request that is not merged is not counted.

A fix is looked up by its exact branch, or by the address in a look. Before, only the 50 newest pull requests of a repository were read, and Chat opens that many in a few days.

## Options

| Option | Good | Bad |
| --- | --- | --- |
| **Remember looks, rank, prove (chosen)** | Uses the turns we have for bugs that can be fixed. No new job, no key, no extra run | A verdict can be wrong. Every rest has an end, except for an error that is not seen again |
| More runs, or more places in a run | Shorter wait | It would have spent them on the same 7 groups. It uses the owner's Claude limit, which already stopped runs |
| Start the fixer at once for each new error | Minutes instead of hours | A run for each busy provider. It can be looked at again when the numbers show that real bugs wait |
| Merge groups with the same sentence into one line | Fewer lines | Three groups of Chat said "every free model failed". One was a prompt that was too long, a real bug, and the others were busy services. So the fixer decides (`same`), not a rule |
| Leave out errors that look like another service's | No turn is lost | It hides the cases where our app should have gone on without that service |
| Call it fixed at the merge, as before | Simple | It says that a pull request was merged, not that the error is gone |

## Consequences

- A fix is called fixed a day to a week later than before.
- For an error that is seen less than once in two days, a week of silence is weak evidence. When it comes later, it comes back to the list all the same, as long as the pull request can be found.
- The fixer can write a verdict to get rid of a hard group. The numbers show it: `looked` grows and `fixed` does not.
- A look can name a pull request that has nothing to do with the error. The proof only shows that the error stayed away after it, so whoever writes the look has to know that it was the cause.
- Anyone who can push a branch to gel can rest a group. Those people can change more than that already.
- What the fixer learns and proposes for either guide waits until a person merges it.
- Which errors reach the list, and how much their text says, is decided in flisk-sh/traces.

## How it is checked

- `tests/trace-proof.test.mjs`: rests, proof, coming back, order and numbers.
- `tests/trace-guide.test.mjs`: the guide names what the code follows, and only a person merges it.
- In the log of `Trace watch`: the line that starts with "Trace groups:".
