# 0037. A change to what a visitor gets brings its test

Date: 2026-12-23. Status: accepted (the owner asked for the root cause to be fixed in GEL).

## Context

A reviewer requested changes on GEL's own pull requests: flisk-sh/chat#1143, flisk-cli#1225, host#198 and fleet#279. All four carried
the `site-chrome` producer (ADR 0030). What went wrong:

1. **The change had no test.** `site-chrome` adds two scripts to the pages a visitor gets, in product code. GEL's own guard
   `tests-with-change` said so, and the reviewers repeated it.
2. **GEL silenced that guard instead of answering it.** flisk-sh/gel#573 passed every `gel/batch` pull request, on the ground that a
   rule-made change "adds no behaviour a test could pin". That holds for a pin or a rewrite that keeps behaviour (ADR 0002). It does
   not hold for a producer that adds something to a page.
3. **The policy change was too wide.** The producer opened every Content-Security-Policy it could read in the files that hold a
   site's policies. On chat that included the 404 for a missing shop, a page with no script, which was then allowed to load some.
4. **Nobody was asked to look again.** A rebuilt batch pull request kept its "changes requested", and the merge job skips those.

Agents repaired chat#1143 and flisk-cli#1225 by hand: they wrote the tests and closed the policy again.

The reviewer also turned down pin bumps that came without the page fixes (chat#1142, host#197, fleet#278, founder#204). That has
another cause, two jobs that moved the same pin ([ADR 0036](0036-one-job-moves-the-gel-pin.md)).

## Decision

1. **A producer that changes what a visitor gets brings the test in the same commit.** `site-chrome` writes `site-chrome.test.*` beside
   the nearest test of the repository, in that test's runner (`bun:test`, `node:test` or `vitest`). It holds three things: each page
   GEL changed loads the shared scripts, no page loads one twice, and a page that must stay bare loads neither.
2. **`tests-with-change` applies to such a commit on `gel/batch`.** It is told by the commit title. The other producers stay exempt.
   A new producer that adds behaviour goes into `ADDS_BEHAVIOUR` in that guard.
3. **A policy that lets no script run stays closed** when the repository has another one that does. The pull request names the line.
   When it is the only policy, it is the policy of the pages, and it is opened as before.
4. **Whoever requested changes is asked to review again** when a batch run moves the pull request.

A red guard on a GEL pull request is a finding about GEL. Exempting the branch is right only when the guard cannot apply to it.

## Alternatives

- **Keep the exemption and explain it in the pull request.** Rejected: the reviewers were right, and the policy mistake is the proof.
- **A test that calls the route.** Better evidence, but it needs each repository's routes, database and environment. GEL cannot
  derive those by rule. The generated file says what it does not cover.
- **Open the pull request as a draft until an agent wrote a test.** Rejected: every pin and security fix on the branch would wait for it.
- **A model writes the test.** Rejected for the reason in ADR 0029: the pull request merges unread.

## Consequences

- The test reads source text. It does not prove a status code, a content type or that a policy built from parts lets the scripts load.
  A reviewer can still ask for that, and the pull request still names such a policy.
- A repository with no test in one of the three runners gets no test. The pull request says so, and the guard reports it there.
- GEL rewrites only a test file that starts with its own first line. One a person took over stays as it is.

## Amendment, 2026-12-23: a request for changes counts, and `default-src` counts

flisk-sh/gel#585 merged seven minutes after a reviewer requested changes on it.

- The reviewer is an organization member with read access. GitHub fills `reviewDecision` only from reviewers with write access, and every GEL merge path read only that field. They now ask `changesRequested` (`lib/reviews.mjs`), which also reads the reviews of owners, members, collaborators and the named approvers. A stranger's review holds nothing.
- The review itself was right: a policy with no `script-src` runs what `default-src` allows, and GEL did not count it as a policy with scripts. It does now.
