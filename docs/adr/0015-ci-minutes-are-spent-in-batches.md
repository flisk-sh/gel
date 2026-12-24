# 0015. CI minutes are spent in batches, not one event at a time

Date: 2026-12-21. Status: accepted. ADR 0051 changes point 1 for gel's own pull requests.

## Context

Billing, December 1–21, 2026 (org settings, Billing and Actions usage metrics):

- $794.67 of Actions use, all of it discounted: public repos are free, and private compute was $2.82 of the $12 included. Nothing is
  billed today. The real costs are queue time on the free plan's concurrent runners, and the private-repo allowance as more repos go private.
- 105,537 minutes and 73,910 job runs in the month. Usage climbed sharply: 16,250 Linux minutes on Dec 20 and 10,111 on Dec 21 by
  the afternoon, against roughly 2,000–6,000 a day earlier in the month.
- On Dec 21, gel was the largest repo at 1,834 of 9,744 minutes (19%), across 570 runs and 29 workflows. After it came 113 repos at
  roughly 80–300 minutes each: every org-job push sets off CI in all of them.
- Month to date, gel: `autofix.yml` 1,460 min, `flisk-ci.yml` 1,365, `dogfood.yml` 1,319, `merge-green.yml` 811. In the week of
  gel's runs read through the API, `Merge green` on `workflow_run` took 616 min over 125 runs. Each run waited up to 30 minutes
  for checks that the scheduled run waits for anyway.
- Rounding: each job bills at least one minute. Small event jobs add up: flisk-cli `discord-founding-role.yml` 2,854 runs,
  `fork-ci-notice.yml` 2,727, `pr-readiness.yml` 1,710, `pr-area-labels.yml` 916, and connectors `worker.yml` 1,316. That is
  about 9,500 billed minutes for work that takes seconds.

## Decision

1. **One waiter.** Only the scheduled and dispatched merge-green runs stay while checks run (`--wait 30`). The run after each GEL
   dogfood run makes a single pass (`--wait 0`). Applies the same rule to any job that polls.
2. **Do not wait on checks that cannot change the answer.** Pin bumps merge on the required check alone (ADR 0014). Next step: org-job
   PRs that touch only `.github/workflows/gel*.yml`, `endowment.yml` or `docs/gel.json` should not start a repo's test, CodeQL or
   Sonar jobs at all (`paths-ignore` in the shared workflows from flisk-sh/.github, rolled out by an org job, never edited by hand).
3. **Batch org changes.** An org job collects its changes and opens or moves one PR per repo per run. It never opens one per
   gel commit. The pin bump already runs every 6 hours, and new org jobs follow the same pattern. Next step: one `gel/batch` branch
   per repo carrying every pending org change, instead of a branch and a full CI wave for each job in `ORG_JOBS`.
4. **Merge small event jobs.** Workflows that only label, comment or check a field (PR readiness, area labels, fork notices, Discord
   roles) are merged into one workflow per repo with one job, and they skip bot authors. Several seconds of work then bill as one
   minute, not five.
5. **Cancel superseded runs.** Every `pull_request` workflow has `concurrency` with `cancel-in-progress: true` keyed on the ref, so a
   push to a PR stops the run for the previous commit.
6. **Measure before and after.** A change made for cost names the minutes it is meant to save, and its PR quotes Actions usage
   metrics for the week before and the week after.

## Alternatives

- **Pay for more minutes or larger runners.** Ruled out: Free plan only, and the owner never pays for billing.
- **Self-hosted runners.** They need a machine that is always on, and the org does not run automation on the Mac.
- **Run fewer guards.** That cuts the work GEL exists to do. It is cheaper to stop running the same work twice.

## Consequences

- Done in this change: the merge-green `workflow_run` pass no longer waits, and pin bumps no longer wait for checks that are not required.
- Points 2 to 5 are follow-up work in flisk-sh/.github, flisk-cli and the org jobs. Each one lands as its own PR with the minutes
  it saved.
- A dogfood-triggered merge pass that finds checks still running leaves the PR to the next scheduled or dispatched run, which can
  come late (ADR 0006). The schedule watchdog covers schedules that GitHub skips.
