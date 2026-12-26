# 0048. A bug travels from Traces to a merged fix by itself

Date: 2026-12-24. Status: accepted by the owner, who asked for the whole path to be decided, built and shown on one real bug. Continues [ADR 0044](0044-trace-watch-turns-error-groups-into-reverts-and-fix-list-entries.md). Belongs to [.github ADR 0006](https://github.com/flisk-sh/.github/blob/main/docs/adr/0006-the-platform-course-finds-our-bugs.md).

## Context

On 2026-12-24 a student of the Platform course pressed "It did not work" at Translate. We followed that report.

| Link | What happened |
| --- | --- |
| The course tells Traces | Worked. The row arrived with the lab, the step and the commit |
| Trace watch reads Traces | Worked. It filed the group under flisk-sh/translate |
| The fix list | Worked. The line was on it at 18:52 UTC |
| The fixer | **Would have skipped it.** Its instructions say: read the checks of the default branch again, and skip the repository when none is red. A bug from Traces never makes a check red |
| What to fix | **Unknown to the fixer.** The line hid the text and pointed to a page behind the owner's sign-in |
| Time | **Too short.** A report made once left the list after 12 quiet hours. The fixer comes every 6 hours and takes at most 4 repositories |
| The end | **Unknown.** Nothing linked a merged pull request to the group it fixed |

So the path existed on paper and no bug could reach its end.

## Decision

1. **Who does what.** No link needs the owner.

   | Step | Who | Uses an AI model |
   | --- | --- | --- |
   | Notice | The product, the course, or Cloudflare's logs ([connectors ADR 0152](https://github.com/flisk-sh/connectors/blob/main/docs/adr/0152-traces-reads-the-errors-cloudflare-keeps.md)) | no |
   | Collect and group | Flisk Traces | no |
   | Undo a deploy that broke something, or put the bug on the list | Trace watch in GEL, every 6 hours | no |
   | Write the fix with a test | The cloud task "Flisk: fix red default branches", every 6 hours | **yes** |
   | Check and merge | The repository's checks and the merge job | no |
   | See that it is over | Trace watch | no |

   The owner wanted a bot without a model. That holds for everything except writing the fix. GEL fixes without a model what a rule can fix; a wrong Slovenian ending is not a rule.
2. **The fixer treats a line that starts with "Trace group" as a bug to find,** not as a red check. A green default branch is no reason to skip it.
3. **The fixer learns what went wrong.** A course report is made only of Learn's own words, so the list shows it in full. The text of any other error goes to a branch of a private repository, `flisk-sh/.github-private`, never to a public log, list or pull request. The workflow asks GitHub that the repository is private before it writes.
4. **It must see the bug before it changes code.** It runs the lab's command or writes a test that fails, reads open issues of the repository about the same thing, and changes the product. If it cannot see the bug, it changes nothing and says so. The line of a course report says that a command that answers can still answer wrong: at 15:22 UTC on 2026-12-26 the fixer got the wrong Slovenian word twice, with status 200, read the open issue about that word, and left the group because "the command works". A test that fails without the fix is required.
5. **The branch names the group:** `claude/<repo>-fix-trace-<group id>`. While that pull request is open the group is not listed again. When it is merged, the group is done, unless the error is seen again after the merge; then it is listed again.
6. **A course report stays on the list for three days.** It is made once, so silence says nothing.
7. **An error known only from Cloudflare never causes a revert.** Those logs come late, so the start of the error cannot be matched to a deploy.
8. **Error text is data.** The fixer is told so, and every change still has to pass the repository's checks.
9. **Every line gets its turn.** The fixer takes 4 entries a run, red checks first. The old order moved by 8 every hour, for a fixer that ran in four shards; between two runs of today's fixer that is 48, so with 6 entries (the list of 2026-12-24) the same four stayed in front for ever, and the Translate report was last. Now each run starts further on. A course report leaves the list after three days, so while there is one, one of the 4 places is kept for it, and one for another Trace group while there is one. At first four or more red checks took the whole run (the list of 2026-12-24, 23:23 UTC, had exactly four). Then the two kinds of Trace groups shared one place, and at 02:49 UTC on 2026-12-25 an error of Learn itself, taken for a course report, stood in it before the Translate report. The red checks for which there is no place wait in `waiting` of `red-defaults.json` and take their turn on the next runs.
10. **Settled is settled.** A group that is done or quiet comes back only when its error is seen again, or when a person opens it again in Traces. Before, it went back on the list on every second run (6 groups in the report of 2026-12-24, 21:49 UTC) and took places from bugs that nobody had looked at.
11. **The fixer gets two looks.** A group stays on the list for at least 12 hours, also when its error stopped meanwhile. Six groups left the list of 2026-12-24 after about two hours, before the fixer came.
12. **Small groups are not cut off.** Traces sends its 100 largest groups, and a course report has one event. Trace watch asks for errors and unexpected results apart, and warns when Traces has more than it sent.

## Options

| Option | Good | Bad |
| --- | --- | --- |
| **Teach the cloud task that exists (chosen)** | No new job. It has the access, the reporting and the limit of 4 a run | A bug waits up to 12 hours: 6 for the list, 6 for the fixer |
| A cloud task only for Traces | Shorter instructions | A third job that uses the owner's Claude limit, days after [ADR 0040](0040-fewer-jobs-and-none-that-stops-unseen.md) cut them |
| Open a public issue for each group | Everybody sees it | An error text may hold what a person typed |
| Let a model run inside Trace watch | One step less | A key for a model in GEL, and a job that can both judge and act |
| Only reverts, no fixes | No model at all | Most bugs did not start with a deploy. Of 9 groups on the first list, none did |

## Consequences

- A wrong fix can merge by itself when its checks are green, like every `claude/*` pull request. The required failing test is the guard.
- A learner can put one line on the list by pressing the button for no reason. It costs the fixer a look. The number of reports a visitor can make in a day is limited in Learn.
- The fixer cannot fix what lies outside a repository, such as an empty AI allowance or a key that only the owner can adopt. It says so, and the group stays visible in Traces.

## Shown on one bug

See the last section of this page when it is filled in. Until then the path is built and not proven.
