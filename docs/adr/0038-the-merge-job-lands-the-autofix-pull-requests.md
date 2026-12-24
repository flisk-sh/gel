# The merge job lands the autofix pull requests

Date: 2026-12-23. Status: accepted. The owner asked for it. The caps and the four runs a day are the author's proposal.

## Context

The autofix opened a pull request, waited up to 18 minutes for its checks and merged it, one repository after the other. One
that was still running was merged by the next night's run. On 2026-12-23 the first `package-metadata` run spent that time on one
macOS build that waited for a runner, with 43 repositories behind it. At most 10 of a fixer's pull requests are open at once and
the loop filled up once a night, so 44 repositories meant about five nights. The merge job left `gel/fix-*` alone on purpose
(ADR 0006), because the autofix had rules of its own: some fixes are for a person, and an MCP fix is proved after its deploy.

## Decision

- The merge job lands a pull request on `gel/fix-<fixer>` when the fixer may merge its own (`autoMerge` in `lib/fixers.mjs`).
- It keeps the autofix's rules: every check green, required or not, and no workflow of that commit still running. It also asks
  that the GEL App opened it, that only GEL committed and pushed to it (GitHub's push record, ADR 0014), that it changes only files the fixer may change, and that its text
  does not hand it to a person. The hold label, drafts, change requests and the 10 minutes after a push count as for any other.
- One per repository and ten per run, as for Dependabot, so a bad one is easy to find.
- The autofix no longer waits. It still merges a green one it finds open and rebuilds a red or conflicting one.
- The code-scanning and config fixers run at 04:41, 10:41, 16:41 and 22:41 UTC instead of once. Not `docker-hardening`: it builds images.
- A check that ended because GitHub had no machine for it is started again, at most every six hours, as one GitHub never started
  already was. That holds for every pull request the merge job looks at.
- `mcp-server` stays as it was: its merge depends on the repository's last deploy. So do the fixers with `autoMerge: false`.

## Alternatives

- Raise the cap of open pull requests: 44 waves of CI at once, on the runners everything else needs.
- GitHub's auto-merge: it waits for the required checks only (flisk-sh/citable#126 merged with its lint job red).
- Put these fixes on `gel/batch`: one that fails would hold the others, and one revert would undo them all (ADR 0036).

## Consequences

- A fixer can land up to 40 repositories a day instead of 10. A wrong fixer spreads faster too: `GEL_PAUSE=1` stops both jobs,
  and `autoMerge: false` stops one fixer.
- A stuck alarm of a fix the merge job landed is closed by the next autofix run, not at the merge.
- In flisk-sh/secrets, and in ship, the merge job lands no fix.
