# 0113. A test must also pass on another day

Date: 2026-12-28. Status: accepted, after [ADR 0102](0102-a-level-is-earned-and-a-mistake-seen-twice-becomes-a-rule.md): a mistake seen twice becomes a rule. It works like the Menu watch of [ADR 0097](0097-a-menu-is-judged-by-its-rows-and-by-its-states.md).

## Context

On 28 December 2026 two tests of videos.flisk.si failed on every pull request. Nobody had changed anything: they had passed at 23:55 the evening before. The site picks its films of the
day by date, that day's film came from the Internet Archive, and the tests expected the hosts of the day before.

The same evening we ran the tests of five products with the clock moved ahead. One more was waiting: a test of Flisk Analytics with clicks from December that asks for the last 30 days. It
would have stopped every pull request there from the middle of January.

Such a test is the worst kind of red. It comes without a change to blame, it blocks the fix of something else, and a product loses its gold for a fault it does not have. No check on a
pull request can see it, because on that day the test is right.

## Decision

**Every night the tests of every public repository run once as they are, and once with the clock 3 and 45 days ahead.** `day-watch.yml`, `scripts/day-watch.mjs`, `lib/day-watch.mjs`.

| Days ahead | Finds |
| --- | --- |
| 3 | what breaks next, with time to repair it |
| 45 | "the last 30 days" over fixed data, and an end date that comes near |

- **Only the clock moves.** A small file is loaded before the tests and changes what `Date` says. A test that sets its own clock keeps it, and that is the repair we ask for.
- **Reported is what fails later and not today**, and only if it does so twice. What is red today has a check of its own.
- **The result goes on the fix list**, as Site watch's and Menu watch's do, so the cloud fixer opens the pull request. It does not make a repository red, and it takes no level away.
- **The code of the repositories runs in a job without a token that can write.** Another job reads its result, checks each line again and publishes it.
- **It blocks nothing.** Tests run with `bun test` or `node --test`, as the repository's script says or, without one, as its test files import. Any other runner is left out, and the log says so.

## Alternatives

- **A guard that reads the tests for `new Date()`.** Neither fault had one: the date came from the product's code. It would report hundreds that are fine.
- **Moving the clock in the CI of every pull request.** Three times the wait on every change, for a fault that has nothing to do with the change.
- **`faketime`.** It moves the clock of git and of certificates too, so installs and requests fail for reasons of their own.
- **400 days ahead as well.** The first run had it, and it named a test that `security.txt` has six months left. That test is right to fail one day: it is the reminder to renew the file.
  Every night looks 45 days further, so nothing that is a fault is missed.

## Consequences

- Every public test suite runs at least three times a night, on GitHub's free minutes for public repositories.
- What does not ask `Date`, such as SQLite's own `date('now')`, still sees today. A test that mixes the two can fail here and never in life. The repair, a
  day of its own, is right for it as well.
- **A program that a test starts, and the dates of files, move along with the clock.** They did not in the first look: three of its five findings were tests that saw two days at once, and no fault of the product.
- Private repositories are not looked at.
- `scripts/day-watch.mjs look` runs on Linux and macOS, not on Windows. Its integration test is left out there; the rules in `lib/day-watch.mjs` are tested everywhere.
