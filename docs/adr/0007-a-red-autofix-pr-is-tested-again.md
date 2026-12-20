# A red autofix pull request is tested again, and an unbuildable image leaves it

## Context

A loop pull request that was red because the default branch was broken stayed red for ever: the rebuild had the same files, so nothing was pushed (flisk-sh/gel#240). One Dockerfile that did not build handed a 25-file pull request to a person, although none of them was broken by the fix (flisk-sh/gel#241).

## Decision

A red loop pull request is pushed again when the default branch moved, and gets today's title and body. A Dockerfile that does not build with the fix keeps its old content and is listed; the rest merges. The stuck alarm is raised for such a file only when its old content built.

## Alternatives

Re-running the failed checks (tests the old merge commit); updating the branch with a merge commit (a commit the loop did not write stops later rebuilds); holding the whole pull request for a person (nobody is asked to merge).

## Consequences

A pull request that is really broken is pushed and tested again each night the default branch moves, and keeps its alarm. An image the repo cannot build raises no alarm here: the repo's own CI has to catch it.
