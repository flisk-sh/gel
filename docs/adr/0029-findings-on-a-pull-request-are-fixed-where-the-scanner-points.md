# 0029. Findings on a pull request are fixed where the scanner points

Date: 2026-12-23. Status: accepted.

## Context

SonarCloud and CodeQL post their findings as comments on pull requests. In the three weeks from 2026-12-02 they posted 191 in
public flisk-sh repositories. They block or clutter a pull request, and GEL did not fix them there:

- The fixers run on a pull request only where the repository calls `gel-fix.yml`. Six repositories do.
- A guard looks for a shape of its own. The scanner often points at a line the guard does not match.
- GitHub's autofix (ADR 0021) writes a fix only for an alert open on the default branch ("Alert is not open on the default ref").
- One scanner check can stay red after the scanner closed its own issue. On flisk-sh/learn#166 SonarCloud closed both
  issues as fixed at 14:16:41, and the `SonarCloud` check posted at 14:17:12 still failed with "2 new alerts". The next
  commit turned it green.

A dry run of GEL's line rewriters on the 191 flagged lines could fix 14. 33 are in test files. Most of the rest follow a value
from input to use (request forgery, log injection, path traversal) or need a choice (a lockfile, an absolute program path, a
new regular expression).

## Decision

ADR 0003 stays: a guard matches lines and follows no data flow. What needs data flow starts from the scanner's own alert.

`scripts/pr-findings.mjs` runs before every merge pass of `Merge green agent PRs`, so a repository calls nothing. It looks at
open `claude/*` pull requests from the same repository (no draft, no `hold`, no fork) and does three things:

1. **Alert fixes.** For each open alert on `refs/pull/N/merge` whose rule has a line rewriter, it rewrites the line the alert
   names. The rewriters are the ones ADR 0002 already allows to merge unread, and each returns nothing for what it cannot prove.
2. **Guard fixes.** Where `GEL guards` failed and the repository has no `gel-fix.yml`, it runs the same fixers that workflow runs.
3. **A check that is behind.** Where the `SonarCloud` check failed, the SonarCloud quality gate passed and no SonarCloud alert
   is open on the pull request, it adds an empty commit so the check is computed again. It never overrides or skips a check.

It does not touch: a file the pull request does not change, a test file, a file whose path names sign-in, sessions, tokens or
secrets, or a Worker's configuration. A pull request gets one such commit: if it is not enough, the job does not try again.
The fixers run with no token in their environment, and no code from the pull request is run.

What is left is for an agent, not for a person: the hourly "PR fast lane" task reads the alerts of a red pull request, changes
the code and adds a test (`.claude/skills/pr-fast-lane/SKILL.md`). It never dismisses an alert or adds `NOSONAR`.

## Not fixed by a rule, and why

| finding | why no rule |
|---|---|
| OS command found through `PATH` (`git`, `gh`, `ps`) | an absolute path runs another program, or none, on a machine that keeps it elsewhere. `bun`, `bunx` and `node` are rewritten |
| client-side and server-side request forgery, API and path traversal | the fix is to check the value, and only the code knows what is valid |
| log injection | the logged value may be a stack trace or an object whose line breaks matter |
| slow regular expressions | a new pattern can accept different text |
| Docker image without a lockfile, server images that run as root | there is no lockfile to freeze, or the server needs root to start |
| generated Dockerfiles | the generator (flisk-sh/flisk-cli) owns them (`Regenerate Flisk Dockerfiles`) |
| anything in a test file | a test holds bad lines on purpose |

## Alternatives

- A model writes the fix inside this job: GEL has an inference key, but the commit would land on a pull request that merges itself
  unread, and nothing proves the behaviour (ADR 0002). The agent above works like any other session: tests, checks, review bots.
- Ask every repository to call `gel-fix.yml`: more than a hundred files to keep, and it still reads guard shapes only.
- Treat a behind check as passed in the merge job: that decides for the scanner. A new commit lets it decide again.

## Consequences

- Rules fix a small part of the findings today. Each new rewriter in `lib/pr-findings.mjs` adds to it.
- A `claude/*` branch can get a commit its session did not make. The session pulls before it pushes.
