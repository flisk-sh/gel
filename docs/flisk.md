# GEL inside Flisk

What Flisk runs around GEL on its own repositories. None of this is needed to use GEL: start with the [README](../README.md).

What GEL is doing across flisk-sh, job by job: [status page](https://github.com/flisk-sh/gel/blob/fix-report/status.md), written again every 6 hours.

## The Flisk house

Repositories of `flisk-sh` get extra checks on top of Core ([ADR 0082](adr/0082-guards-are-split-into-core-and-house.md), [ADR 0087](adr/0087-how-a-repository-gets-its-house.md)). Another repository can take one by naming it under `"guards"`, or all with `"house": "flisk"`. They are listed in [guards.md](guards.md).

`gel grade` grades `click-map`, `ice-score` and `product-brief` as bad, passed, good, high or super high. [`e2e/README.md`](../e2e/README.md) gives the thresholds and shows which grades have a real example.

## Lanes

GEL picks a risk lane from the changed files, never from a label: **A** docs and tests, **B** product code, **C** workflows, `docs/gel.json`, auth, payment, secrets, migrations, Dockerfiles and deploy config, where a person approves.

The lane also sets how much CI runs. `gel lane --base <sha>` prints the plan and writes it to the job outputs, and the shared Flisk CI (`flisk-sh/.github`) follows it:

| Lane | Package scripts | Python | CodeQL |
| --- | --- | --- | --- |
| A docs, tests, copy | lint, typecheck (and test when a test file changed) | pytest only when a test changed | skipped |
| B product code | lint, typecheck, test, build | pytest | yes |
| C sensitive paths | B plus test:integration, test:e2e, integration, e2e | pytest | yes |

A push to the default branch, the weekly run and a manual run have no diff to judge, so they always run lane C. `"minLane": "B"` (or `"C"`) in `docs/gel.json` sets a floor for a repo; a change can raise the lane, never lower it.

## Jobs across the organisation

**Keeping pins current**: the `Batch org changes` workflow runs every 6 hours, so merges are batched. It waits for gel's own checks on the new commit, then opens one PR per repo, which the merge job lands by itself once every checks pass. Each PR moves the pin in `gel.yml` and, where the repo has it, `gel-fix.yml` (both `uses` and `gel_ref`) to the newest `main` commit whose `selftest` and GEL checks passed. The next run updates that PR instead of opening another. In a repo with `"mode": "block"`, guards that did not block at the old pin go into `docs/gel.json` as `"report"`, so a bump never turns CI red by itself. It runs with the `GEL_AUTOFIX_GITHUB_TOKEN` secret, which needs write access to contents, pull requests and workflows. Set the variable `GEL_PAUSE` to 1 to stop it. To run it by hand: `node scripts/bump-pins.mjs --org your-org [--only a,b] [--sha <full sha>] [--apply]`.

**Every Worker deploys**: the `Ensure deploy workflow` workflow runs daily. A public Worker repository without a deploy gets the shared one from flisk-sh/.github, unless an automatic release could do harm there. One self-merging PR per repo on `gel/deploy-workflow`. Dry run: `node scripts/deploy-workflow.mjs [--only a,b]`.

**CI skips what cannot change**: the `Trim CI` workflow runs daily. In every repo, a workflow that calls the shared tests, CodeQL or dependency review from flisk-sh/.github skips a PR whose files are only `.github/workflows/gel*.yml`, `.github/workflows/endowment.yml` or `docs/gel.json`, so a pin bump runs the GEL guards alone. Each `pull_request` workflow without a concurrency group gets one per PR that cancels the run for the previous commit. One self-merging PR per repo on `gel/ci-trim` ([ADR 0015](adr/0015-ci-minutes-are-spent-in-batches.md)). Dry run, which also lists every workflow it leaves alone and why: `node scripts/ci-trim.mjs --max all`.

**Deploys prove new tokens**: the `Ensure deploy event` workflow runs daily. It makes every deploy workflow that reads `CLOUDFLARE_API_TOKEN` also run on `repository_dispatch` `deploy-token-rotated`, which flisk-sh/secrets sends after it stores a new token. One self-merging PR per repo on `gel/deploy-event`. Dry run: `node scripts/deploy-event.mjs [--only a,b]`.

**Open source basics**: the `Open source basics` workflow runs daily over every public repo, with or without GEL ([ADR 0127](adr/0127-gel-adds-what-an-open-source-repository-needs.md)). It writes topics and a description where GitHub has none, from [`house/flisk/topics.json`](../house/flisk/topics.json) or the repo's own files, and puts the link of the repo's own site in the Website field and after the description. A missing licence is one PR per repo on `gel/licence`: it merges by itself where `package.json` already says MIT, and otherwise carries `hold` until the owner takes the label off. Dry run: `node scripts/open-source.mjs [--only a,b]`.

**Reviewers on every PR**: the `Ensure reviewers CODEOWNERS` workflow runs daily. It makes `@flisk-sh/reviewers` a code owner in every public repo that runs GEL, so GitHub asks that team to review each new PR. It opens one PR per repo on `gel/codeowners`, with auto-merge on, and skips repos where the team has no write access. To run it by hand: `node scripts/codeowners.mjs [--only a,b] [--team @org/team] [--apply]`.

## Distribution (dry run)

`gel distribute --dry-run [--root .] [--json]` reads `docs/capabilities.json` and prints, for each surface (API, MCP, CLI, SDK, action, listing, website), what GEL would generate from it next to what the repo has by hand. It writes nothing, fetches nothing and publishes nothing. A capability with no `method` is assumed GET.

## Org view and releases

The [Cilytics](https://cilytics.flisk.si/) org view, and the release gate and deploy health workflows in [flisk-sh/.github](https://github.com/flisk-sh/.github).
