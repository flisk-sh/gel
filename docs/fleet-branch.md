# One `gel/fleet` branch per repo

Design note for [ADR 0015](adr/0015-ci-minutes-are-spent-in-batches.md), point 3: every pending fleet change rides on one branch and one PR per repo, not one branch and one CI wave per job in `FLEET`. Status: stage 1 built, 2026-12-21: `scripts/fleet.mjs`, the `Fleet` workflow, and two producers, `lib/fleet/pin.mjs` and `lib/fleet/ci-trim.mjs` (interface in `lib/fleet/batch.mjs`, tests in `tests/fleet*.test.mjs`). Not built yet: the fallback of a producer that turns the PR red twice.

## What it costs today

Each fleet job in `lib/merge-green.mjs` `FLEET` writes its own branch (`gel/bump-pin`, `gel/codeowners`, `gel/deploy-event`, `gel/ci-trim`, …) and opens its own PR. Each PR runs the repo's whole PR CI. After it merges, the push to the default branch runs CI again.

Week of Dec 14–20, 2026 (GitHub search, `author:app/flisk-gel`):

- 719 fleet PRs in 92 repos, 7.8 per repo.
- 468 of them were pin bumps. The other 251 came from 11 other jobs (safe deploy 48, install scripts 25, privacy page 21, docker 16, job permissions 15, deploy event 15, MCP probe 14, …).
- A sample of 20 fleet PR heads from Dec 19–20 averaged 8.4 check runs that were not skipped. Each one bills at least one minute.

So the 251 non-pin PRs started about 2,100 job runs on their PR heads, plus one push wave each on merge. Most of them landed in a repo that got a pin bump within the same 6 hours.

## Proposal

One workflow, `Fleet` (`scripts/fleet.mjs`), runs every 6 hours, the pin bump's cadence. For each repo it:

1. Asks every **producer** what it would change, against the repo's default branch as it is now.
2. Writes one commit per producer that has a change, all in one push to `gel/fleet`. One push means one CI wave.
3. Opens the PR, or moves it if it is open. Its body has one section per producer, and its title lists them: `chore(gel): fleet changes (pin v1.18.0, ci-trim, codeowners)`.
4. Hands the PR to the merge-green job, as `makeSettle` does today.

A producer is what each fleet script becomes once its loop over repos and its PR handling move into `scripts/fleet.mjs`:

```js
// lib/fleet/<name>.mjs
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
- **One red producer must not hold the rest.** When a `gel/fleet` PR goes red twice with the same producer in it, that producer leaves the batch for that repo and opens on its own branch `gel/<name>`, the way it does now. A comment says which one and why. The others keep moving.
- **One writer.** All producers run in one workflow run with `concurrency: group: fleet`, so two jobs never race on one branch. Producers that must react at once (a push to gel changing a rewrite) start a `Fleet` run limited to themselves with `--only-producer <name>`. It still moves the one branch.
- **Kill switches stay.** `GEL_PAUSE` stops the whole run. A producer can be turned off by itself with the repository variable `GEL_FLEET_SKIP=<name>,<name>`.

## Migration

1. Build `scripts/fleet.mjs` with two producers: the pin bump and `ci-trim`. Their own workflows stay, but on a repo where `gel/fleet` is open with their change, they do nothing, except close their own open PR there (`yieldToFleet` in `lib/fleet-pr.mjs`; one with a hand commit stays). Done.

   Two details the design left open: a producer gets an optional `setup(ctx)`, run once per run (the pin's target commit), and a producer that is not `due` is still planned on a repo whose branch holds its commit, so a rebuild never drops a change because of the clock. Producers are planned in order, each reading the files the ones before it planned, so two that edit one file (`ci-trim` adds concurrency to `gel.yml`, the pin moves it) do not overwrite each other.
2. Move the other producers one PR at a time. Each move adds `gel/fleet` to the producer's skip check and closes its own open PRs once `gel/fleet` carries the same files (the `close … already done` path the scripts have).
3. When no producer opens its own branch any more, `FLEET` keeps `gel/fleet` plus the fallback branches.

## Expected savings and how to measure them

- The 251 non-pin PRs a week stop being PRs of their own. Each lands in the pin bump's wave for its repo: about 2,100 job runs on PR heads and about 250 push waves on merge a week saved, if the mix stays as it was on Dec 14–20.
- The open question is batches that mix a `gelOnly` pin with a non-GEL change. Those lose the cheap path of point 2 and run full CI once. That is still one full wave where today there is a pin-only wave plus a full wave.
- Measure as ADR 0015 point 6 asks: fleet PRs per repo per week (search `author:app/flisk-gel`), and non-skipped check runs on their heads, for the week before `Fleet` takes over the first two producers and the week after.

## Not chosen

- **Each job keeps its workflow and rebases onto `gel/fleet`.** Fewer PRs, but every job's push is still a CI wave. Cancel-in-progress (point 5) would cancel some of them, but each started run still bills its minute.
- **A merge queue.** GitHub's merge queue batches merges, not the CI on each PR, and it needs a ruleset change in every repo.
