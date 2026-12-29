# GEL repairs what was repaired by hand

Date: 2026-12-29. Status: accepted (a maintainer asked for GEL to do what was done by hand that day). Extends [ADR 0024](0024-config-gaps-are-fixed-by-rule-in-the-autofix-loop.md) and [ADR 0040](0040-fewer-jobs-and-none-that-stops-unseen.md).

## Context

On 2026-12-29 thirteen repositories had red workflows, and an agent repaired them by hand. Two things kept GEL from doing it:

- **It did not see most of them.** `Red default branches` read the checks of the newest commit. A job that runs by the clock and fails goes out of sight with the next merge. At 17:40 UTC that hid failed runs in host, website, analytics, chat and platform.
- **One kind of mistake came back in four repositories and had no rule.** Dependabot was set to `npm` where the lockfile is `bun.lock` (host, analytics, fleet, chat).

## Decision

1. **The list also holds a workflow whose newest run on the default branch failed on an older commit** (`lib/red-workflows.mjs`). Left out are workflows that are switched off or deleted, a run a person started by hand, a job stopped by billing, and a run from before a merged CI repair: its next run has to tell. The line says that the checks of the newest commit can be green, because the fixer skips a red check when nothing is red.
2. **A north star that was measured and missed its target is not on the list.** That is red on purpose, and only the product can change it. GEL knows it by the number that the run published. A run that published none is broken and is listed.
3. **`dependabot-lockfile` is a new check with a fixer.** It reports. The fixer changes one word that a person wrote, which `dependabot-config` never does, because the entry cannot work as it is.
4. **What needs judgement stays with the cloud fixer.** The other repairs of that day were each a case of its own: a test that asked the real network, a deploy check that looked for old text, a check that tried one sample. A rule for one case would guess. How each was repaired is in [docs/red-checks.md](../red-checks.md), and the list names that file. A person merges every change to it ([ADR 0081](0081-an-error-from-traces-is-settled-only-when-it-stays-away.md)).

## Alternatives

- **Rerun every failed scheduled job first.** Rejected: ADR 0056 does that for failed downloads, and the others fail again.
- **Read the scoreboard of Cilytics.** Rejected: it is written once an hour from the same source, and it counted deleted workflows until that day.
- **A check for a file taken from a branch and compared with a fixed sha256** (fleet, linux2wasm). Written and taken out again: the one place we know is in a `vendor` folder, which no check reads, so it could not show that it finds the mistake (ADR 0107).

## Consequences

- Three more GitHub requests per repository and hour, more where something failed.
- A repaired weekly job leaves the list when its repair merges, and comes back when the next run fails.
- A workflow that failed more than 14 days ago and has not run since is not found.
