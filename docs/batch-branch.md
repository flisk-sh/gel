# One `gel/batch` branch per repo

> Since [ADR 0036](adr/0036-one-job-moves-the-gel-pin.md) the pin is written here only: the `Bump GEL pins` job and its branch `gel/bump-pin` are gone, and the pin never leaves the batch.

Design note for [ADR 0015](adr/0015-ci-minutes-are-spent-in-batches.md), point 3: every pending org change rides on one branch and one PR per repo, not one branch and one CI wave per job in `ORG_JOBS`. Status: stage 3 built, 2026-12-21: `scripts/batch.mjs`, the `Batch org changes` workflow, the producers in `lib/batch/` (list in `lib/batch/index.mjs`, interface in `lib/batch/plan.mjs`, tests in `tests/batch-*.test.mjs`), and the red-twice rule.

## What it costs today

Each org job in `lib/merge-green.mjs` `ORG_JOBS` writes its own branch (`gel/bump-pin`, `gel/codeowners`, `gel/deploy-event`, `gel/ci-trim`, …) and opens its own PR. Each PR runs the repo's whole PR CI. After it merges, the push to the default branch runs CI again.

Week of Dec 14–20, 2026 (GitHub search, `author:app/flisk-gel`):

- 719 org PRs in 92 repos, 7.8 per repo.
- 468 of them were pin bumps. The other 251 came from 11 other jobs (safe deploy 48, install scripts 25, privacy page 21, docker 16, job permissions 15, deploy event 15, MCP probe 14, …).
- A sample of 20 org PR heads from Dec 19–20 averaged 8.4 check runs that were not skipped. Each one bills at least one minute.

So the 251 non-pin PRs started about 2,100 job runs on their PR heads, plus one push wave each on merge. Most of them landed in a repo that got a pin bump within the same 6 hours.

## Proposal

One workflow, `Batch org changes` (`scripts/batch.mjs`), runs every 6 hours, the pin bump's cadence. For each repo it:

1. Asks every **producer** what it would change, against the repo's default branch as it is now.
2. Writes one commit per producer that has a change, all in one push to `gel/batch`. One push means one CI wave.
3. Opens the PR, or moves it if it is open. Its body has one section per producer, and its title lists them: `chore(gel): batched changes (pin v1.18.0, ci-trim, codeowners)`.
4. Hands the PR to the merge-green job, as `makeSettle` does today.

A producer is what each org script becomes once its loop over repos and its PR handling move into `scripts/batch.mjs`:

```js
// lib/batch/<name>.mjs
export default {
  name: "ci-trim",
  title: "ci(gel): skip GEL-only PRs in the shared CI, cancel superseded PR runs",
  gelOnly: false,          // true when it writes only .github/workflows/gel*.yml, endowment.yml or docs/gel.json
  due: (now) => true,      // a daily producer says no outside its hour; plan() then is not called
  plan: async ({ repo, base, read, api, required }) => ({ files: [{ path, content }], body: "…" }) | { skip: "why" },
};
```

The pure rewrites in `lib/<name>.mjs` stay as they are, and their tests too. Only the I/O moves.

### Rules

- **Rebuilt from the base every run.** Each run plans every producer from the current default branch, so a moved base never needs a merge or a conflict fix. The branch is force-pushed only when the planned files differ from what it holds (the `have` check the scripts make today).
- **A hand commit stops the rebuild.** `heldByHand` takes a RegExp of every producer's title. A branch with a commit that none of them made is left alone and reported, as today.
- **How it merges depends on what is in it.** A PR whose producers are all `gelOnly` merges on the required check alone (ADR 0014), and the shared CI skips it (`paths-ignore`, point 2). A PR with any other producer waits for every check.
- **One red producer must not hold the rest.** When a `gel/batch` PR goes red twice with the same producer in it, that producer leaves the batch for that repo and opens on its own branch `gel/<name>`, the way it does now. A comment says which one and why. The others keep moving.
- **A red default branch is not the PR's fault.** When every failed check of the PR also failed on the commit the branch was built on, no producer gets a mark. Once those checks pass on the default branch, the next run builds the branch again, also with the same files. Before 26 December 2026 such a PR stayed red until a producer had something new (flisk.si#235).
- **One writer.** All producers run in one workflow run with `concurrency: group: batch`, so two jobs never race on one branch. Producers that must react at once (a push to gel changing a rewrite) start a batch run limited to themselves with `--only-producer <name>`. It still moves the one branch, so it also plans every producer whose commit an open PR holds: a limited run never drops or closes another producer's change. Where such a producer cannot run (its `setup` failed), the PR is left as it is.
- **Alerts first.** One run opens at most 25 PRs. Repos with an open Dependabot alert are taken first (a producer's optional `urgent(state)`), so a pin bump everywhere never makes a security fix wait.
- **Every repo gets a turn.** The other repos go by name, and each 6-hour window starts about 25 further on. Before 26 December 2026 the last pushed repo went first. A merged batch PR is a push too, so the same 25 repos filled every run and about 100 waited until someone started a run without a cap.
- **Kill switches stay.** `GEL_PAUSE` stops the whole run. A producer can be turned off by itself with the repository variable `GEL_BATCH_SKIP=<name>,<name>`.

## Migration

1. Build `scripts/batch.mjs` with two producers: the pin bump and `ci-trim`. Their own workflows stay, but on a repo where `gel/batch` is open with their change, they do nothing, except close their own open PR there (`yieldToBatch` in `lib/org-pr.mjs`; one with a hand commit stays). Done.

   Two details the design left open: a producer gets an optional `setup(ctx)`, run once per run (the pin's target commit), and a producer that is not `due` is still planned on a repo whose branch holds its commit, so a rebuild never drops a change because of the clock. Producers are planned in order, each reading the files the ones before it planned, so two that edit one file (`ci-trim` adds concurrency to `gel.yml`, the pin moves it) do not overwrite each other.
2. Move the other producers one PR at a time. Done for `deploy-event` and `safe-deploy`, the two biggest after the pin (15 and 48 PRs on Dec 14–20). safe-deploy's check that deploys still get through stays in its own job, which stands back only after that check. Then refresh-mcp-probe (`mcp-probe`), deploy-workflow, codeowners and bench-refresh moved too. The `gel/fix-*` fixers of the nightly autofix (149 PRs that week) edit product code, not workflows, and move last, if at all.

   `icons` is the tenth: it delivers the icon files that flisk-sh/flisk-emoji builds, to the repos in its `consumers.json`, and replaces exact copies of a retired icon (`out/old.json` there) in every repo. It writes images, so a producer may return a file as `base64`.

   `dependabot-alerts` is the ninth producer (ADR 0013): every repo, private ones included. A private repo gets its `gel/dependabot-alert` PR only once the producer left its batch. The red-twice rule is built too: the PR body keeps a hidden `<!-- gel-batch … -->` marker of the red head commits it saw, and of the producers that left. A red head counts against the producers on it that are not `gelOnly` (all of them, when every one is). One that was on two different red heads leaves the batch for that repo; a comment says which and why. The rebuild then drops its commit, so its own job no longer sees `gel/batch` carrying it and opens it on `gel/<name>` again. The marker lives as long as the PR, so a producer gets another try in the next batch PR. Each move adds `gel/batch` to the producer's skip check and closes its own open PRs once `gel/batch` carries the same files (the `close … already done` path the scripts have).
3. When no producer opens its own branch any more, `ORG_JOBS` keeps `gel/batch` plus the fallback branches.

## Expected savings and how to measure them

- The 251 non-pin PRs a week stop being PRs of their own. Each lands in the pin bump's wave for its repo: about 2,100 job runs on PR heads and about 250 push waves on merge a week saved, if the mix stays as it was on Dec 14–20.
- The open question is batches that mix a `gelOnly` pin with a non-GEL change. Those lose the cheap path of point 2 and run full CI once. That is still one full wave where today there is a pin-only wave plus a full wave.
- Measure as ADR 0015 point 6 asks: org PRs per repo per week (search `author:app/flisk-gel`), and non-skipped check runs on their heads, for the week before `Batch org changes` takes over the first two producers and the week after.

## Not chosen

- **Each job keeps its workflow and rebases onto `gel/batch`.** Fewer PRs, but every job's push is still a CI wave. Cancel-in-progress (point 5) would cancel some of them, but each started run still bills its minute.
- **A merge queue.** GitHub's merge queue batches merges, not the CI on each PR, and it needs a ruleset change in every repo.

## What stage 3 added

- A producer that measures something writes new timestamps every time. `ctx.kept(path)` reads the file as the open branch holds it, so `mcp-probe` and `bench-refresh` reuse that outside their hours and the branch is not force-pushed for nothing.
- `deploy-workflow` keeps its cap of 5 new repos a run (each is a first automatic release). A person who closed its own PR, or a batch PR that carried it, has said no; a close by the job itself does not count.
- `mcp-probe` and `bench-refresh` measure the hosted servers, so the `Batch org changes` workflow gets `GEL_MCP_KEYS`, `CLOUDFLARE_ANALYTICS_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.
