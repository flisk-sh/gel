# 0014. GEL pin bumps merge on the required check alone

Date: 2026-12-21. Status: accepted.

## Context

`scripts/bump-pins.mjs` opens `chore(gel): bump pin to <sha>` on `gel/bump-pin` in every flisk-sh repo. Each one changes a single
SHA in GEL's own workflow files. The merge-green job still held it until every check had passed: CodeQL, SonarCloud, dependency
review and the repo's tests (flisk-sh/grow#253: ten checks for a two-line change to `.github/workflows/gel.yml` and
`endowment.yml`). Those checks judge code the bump does not touch, so they cannot fail because of it. Waiting for them across
some 110 repos kept a bump open for hours and held runners the rest of the org was queued for. The owner asked (2026-12-21) that
these PRs merge on every repo without waiting for CI.

## Decision

`pinBump(pr)` in `lib/merge-green.mjs` marks a pull request as a pin bump when all of these hold:

- its branch is `gel/bump-pin` and its title is `chore(gel): bump pin to <hex sha>`;
- every changed file is in `BUMP_PATHS`: `.github/workflows/gel.yml`, `gel-fix.yml`, `endowment.yml`, `docs/gel.json`;
- every commit was written by GEL (`flisk-gel[bot]`, `flisk-gel`, or the conflict job's `GEL autofix`);
- only GEL's accounts pushed to the branch, by GitHub's push record (amended 2026-12-24, below).

A pin bump merges as soon as the checks the base branch's rules require have passed (usually just `gel / GEL guards`; read from
`repos/<repo>/rules/branches/<base>`). Other checks are not waited for, and a failed one does not hold it. It always waits for
the GEL guards too, where no rule requires them (amended 2026-12-24, below). Drafts, the `hold` label, conflicts and requested changes still keep it open. A PR that fails any
condition, for instance because someone pushed a fix to the branch, goes through the normal rules of ADR 0006.

Where GitHub has no rules to read (a private repository on a free plan answers HTTP 403), nothing says which check is required,
so the pull request waits for every check, like any other.

The required GEL check stays. It is the one check a bump can turn red (new guards), GitHub enforces it at merge anyway, and when
it fails the bump has found something real in that repo (the PR body says so).

## Amended 2026-12-24

With no required check, a pin used to merge on the first pass. flisk-sh/founder#207 merged 12 seconds before its GEL guards finished,
so a pin with a newly failing guard would have turned the default branch red. The merge job now waits for the GEL guards on every
pin, by their check name (`gel / GEL guards`, or `gel` where a repo runs the action in its own job), and still for no other check that
is not required. 28 public repositories also got the "GEL required" ruleset. `homebrew-tap`, `scoop-bucket` and `skill-news` did not:
their own workflows push to the default branch, which the ruleset would refuse.

A commit's author is what its pusher wrote: git takes any name, and GitHub shows the login that belongs to the email. So a commit
that named `GEL autofix` passed as GEL's own (flisk-sh/gel#600). The merge job now also reads `repos/<repo>/activity` for the
branch, where GitHub records the account that signed in to push. Every push since the branch was created must be GEL's, and the
newest must be the head commit; a record that is missing or incomplete counts as someone else's. The same holds for the autofix
(ADR 0038) and Dependabot pull requests, which are then left to a person. Signed commits would prove it too, but the autofix
commits with plain git and has no key.

The same day the rule was extended to every branch in `ORG_JOBS`, `gel/batch` first. Without the fast lane such a pull request
still merged once every check passed, whoever had pushed to it, and in `secrets` too, where no other agent pull request merges: the
branch name was the only proof. Now a push by anyone else leaves it to a person. The jobs that merge their own
branch ask the same before they do: `gel/safe-deploy` (`land` in `lib/safe-deploy-land.mjs`), the autofix (`mergeGreen` in
`scripts/autofix.mjs`) and the code-scanning fixes (`holdMerge` in `lib/fix-alerts.mjs`). With the personal fallback token the
pushes are that person's, so those pull requests wait until the App works again.

## Amended 2026-12-25

One push by a person held a `gel/batch` pull request for as long as its branch lived, also after GEL had rebuilt the branch from the
default branch and nothing of that push was left. Eight pull requests waited like that (flisk-sh/gel#657, flisk-sh/chat#1189). GEL now
merges such a pull request again when `replacedByGel` in `lib/merge-green.mjs` holds:

- the push record is complete, GEL made the branch, and after the last push by anyone else GEL force-pushed it and pushed the head;
- the commits are one line without merges, from the default branch to the head;
- none of them is in what anyone else pushed (GitHub's compare of each such push with the head);
- GitHub signed each one as made by the GEL App;
- none comes from a producer that reads the open branch (`CARRIES_OVER`).

No single one of these is enough. Git takes any name, so a name proves nothing. GitHub's signature does not either: a squash merge
names the pull request's author, so a person who squash merges a pull request of GEL's into a branch of their own can get a signed commit
in GEL's name with their code in it. They have to push it, and the push record shows that. The record alone misses what GEL copies: `mcp-probe`
and `bench-refresh` keep the measurement the open branch holds, so what somebody wrote there would come back in a commit GEL signs.

Every read names a commit and the merge asks for that same head (`--match-head-commit`), so GitHub refuses it when a push lands in between.
Only `gel/batch` gets this, because only its job was checked for what it carries over, and not in `secrets`. Such a pull request
waits for every check, a pin too. Whoever holds the App's key is GEL to all of these rules, as before.

## Alternatives

- **Merge with no check at all** (bypass the ruleset). The flisk-gel App is not a bypass actor, and adding it would let every org-job
  PR skip the rules. A new guard that blocks would then turn the repo's default branch red instead of the PR.
- **`[skip ci]` in the bump commit.** That also skips the required GEL check, so GitHub would never let the PR merge.
- **`gh pr merge --auto`.** It waits for required checks only, which is what we want here, but ADR 0006 explains why the job merges
  instead: admin bypass, and a job that moves its own branch.

## Consequences

- A bump lands minutes after its GEL check passes, not hours later, in every repo except `ship`, where only a person may merge.
- The other checks on a bump PR keep running after the merge and still use minutes. ADR 0015 covers cutting them.
- A repo whose tests depend on GEL's workflow files could merge a bump that breaks them. Nothing like that exists today. If one
  appears, its push to the default branch goes red and the red-defaults fixer picks it up.
- Tests: `tests/merge-green-pin-bump.test.mjs`.
