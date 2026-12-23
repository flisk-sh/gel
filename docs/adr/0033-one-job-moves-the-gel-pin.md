# 0033. One job moves the GEL pin

Date: 2026-12-23

## Status

Accepted. Replaces the two-job arrangement in [docs/batch-branch.md](../batch-branch.md); the merge rule of [ADR 0014](0014-pin-bumps-merge-on-the-required-check-alone.md) is unchanged for pins on `gel/batch`.

## Context

On flisk-sh/chat#1143 the conflict job said "workflows and lock files are not resolved here". In its last 60 runs it handled 46 conflicts and resolved 6. Of the other 40, 24 were refused for a workflow file, and 23 of those 24 were GEL's own pin pull requests.

GEL made those conflicts itself. Two jobs moved the same pin line: `Bump GEL pins` on `gel/bump-pin`, and `Batch org changes` on `gel/batch`. The first stood back only when an open `gel/batch` pull request already carried the pin. The second never looked at the first. Different concurrency groups let them run at the same time:

- 18:47 to 19:30: a batch run.
- 18:58 to 19:02: a bump run. It logged "0 left to gel/batch, 25 opened", chat#1142 among them.
- 19:02: the batch run opened chat#1143, with the pin in it.

A later batch run moved its branch to a newer commit. Whichever merged first put the other in conflict.

Nothing got such a pull request out again:

- the conflict job never touches a workflow file;
- the bump job skipped a repo whose default branch was on the target, and left its open pull request there;
- the batch job leaves a branch with a hand commit alone, and it counted the conflict job's own merge commit as one.

## Decision

- `Batch org changes` is the only job that moves the pin. `Bump GEL pins` and `scripts/bump-pins.mjs` are removed. The pin producer has `stays: true`: the red-twice rule never takes it off `gel/batch`, because it has no other branch.
- A batch run closes the pull requests left on `gel/bump-pin`, except one with a hand commit.
- The conflict job resolves one workflow conflict: the pull request changed nothing in the file but the GEL pin. It takes the base branch's copy unchanged. No model sees the file, and nothing reaches a workflow that is not already on the base branch. Every other workflow conflict is still refused.
- When both sides added the same lines and one side has more, the conflict job keeps the larger side. It used to paste both, so a file added on both sides came out twice and was refused.
- The conflict job's merge commit does not count as a hand commit, so the batch job can still rebuild the branch.

## Consequences

- A pull request can take an older pin than it had, until a batch run moves it on.
- A pin that turns the GEL check red holds that repo's `gel/batch` pull request until it is fixed. The other producers can still leave for their own branches.
- One run still opens or moves at most 25 pull requests.
- The other old jobs (`ci-trim`, `codeowners`, `deploy-event`, `safe-deploy`, `bench-refresh`, `dependabot-alerts`) still have the same gap with `gel/batch`. None of the 24 workflow conflicts came from them. If one does, move it the same way.
