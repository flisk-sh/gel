---
name: pr-fast-lane
description: Push the org's open claude/* pull requests to merge now. Use for "/pr-fast-lane", "fast lane", "merge the green PRs", or "why is this agent PR stuck". Never asks a person to do a step.
---

# PR fast lane

The merge, conflict and fix jobs already exist; this skill only runs them now and reports. Never merge, rebase or hand-edit an agent PR (see AGENTS.md).

1. Dispatch, in this order, with `-R flisk-sh/gel`:
   - `gh workflow run "PR conflicts"` (resolves conflicts, so checks run again)
   - `gh workflow run "Merge green agent PRs"` (squash merges every green `claude/*` PR)
   - `gh workflow run "Autofix"` only if a PR is red because of a guard.
2. Wait for each run: `gh run list -R flisk-sh/gel --workflow "<name>" -L 1`, then `gh run watch <id> --exit-status`.
3. Report one line per open PR: number, merged / waiting on checks / red (check name and first error line) / held (draft or `hold` label).
4. A red PR that no fixer picks up: read the failing log, fix it on its own branch (`claude/*`, never force-push someone else's), and leave the merge to the job. For a red `SonarCloud` or `CodeQL` check, read its alerts (`gh api "repos/flisk-sh/<repo>/code-scanning/alerts?ref=refs/pull/<n>/merge&state=open"`), change the code and add a test; never dismiss an alert and never add `NOSONAR` (ADR 0029). A PR that needs a decision: convert it to draft and say why in the report, not as a task for the person.

Kill switch: repository variable `GEL_PAUSE=1` stops all of these jobs; do not work around it.
