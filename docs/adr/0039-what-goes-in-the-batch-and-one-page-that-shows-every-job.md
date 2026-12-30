# What goes in the batch, and one page that shows every job

Date: 2026-12-23. Status: accepted. Completes [ADR 0015](0015-ci-minutes-are-spent-in-batches.md), point 3.
Was 0036 to 0038 for a while, numbers that other ADRs also took.

## Context

GEL has 45 workflows, 13 batch producers and 22 guard fixers. Some changes go in the batch (`gel/batch`, one pull request per
repository), some open a pull request of their own, and nothing showed which, or whether each one works. The owner lost the overview.

Measured on 2026-12-23, over the pull requests opened since December 16:

- The GEL version is a batch change, but its old job runs 12 minutes before the batch and takes it first: 1,145 pull requests of its
  own against 353 in a batch. 20 of its pull requests were open with a conflict, because the batch had merged the same line.
- 348 of 426 batches carried one change only, mostly the version.
- Six producers never delivered through a batch. Their old jobs had done the work before the batch started, and nothing was left.
- `safe-deploy` failed 10 of its last 32 runs. The report of what each fixer merged showed none of this.

## Decision

A change **goes in the batch** when GEL writes the same mechanical change into many repositories and the change does not depend on
what the product does:

| In the batch | What |
|---|---|
| `pin` | the GEL version |
| `ci-trim`, `codeowners`, `deploy-event`, `deploy-workflow`, `safe-deploy` | CI, deploy and ownership files |
| `mcp-probe`, `bench-refresh` | measurements that go stale |
| `dependabot-alerts` | lockfile updates |
| `icons`, `shared-pages`, `site-chrome`, `third-party-hosts`, `sitemap`, `every-site` | files every site shares |
| `principles` | the block in `AGENTS.md` that points to the org's principles (added 2026-12-24, [ADR-0008](https://github.com/flisk-sh/.github/blob/main/docs/adr/0008-principles-and-threat-model-live-in-this-repository.md)) |
| `service-jwt` | the service token file from flisk-sh/connectors (added 2026-12-24, [ADR 0046](0046-a-synced-copy-needs-no-test-and-no-hand-made-pull-request.md)) |
| `template-tags` | the newest release of each starter template in flisk-cli (added 2026-12-24, [ADR-0011](https://github.com/flisk-sh/.github/blob/main/docs/adr/0011-a-template-releases-itself.md)) |
| `install-deps` | the current `install-deps.sh` of Flisk in place of the old copy, in repositories that commit one (added 2026-12-25, [flisk-cli#993](https://github.com/flisk-sh/flisk-cli/issues/993)) |
| `sync-retry` | three tries in `scripts/sync-service-jwt.mjs` where a workflow runs it with `--check`, so one 503 from GitHub no longer turns a pull request red (added 2026-12-26) |
| `portal-kit` | the shared folder `kit/` of flisk-sh/portal-template in every portal (added 2026-12-27, [ADR 8 there](https://github.com/flisk-sh/portal-template/blob/main/docs/adr/0008-gel-brings-the-kit-to-every-portal.md)) |
| `menu` | the rows of the side menu that have one right answer, with their test, in the first two sites (added 2026-12-27, [ADR 0100](0100-a-menu-row-is-repaired-only-where-one-answer-is-right.md)) |
| `game-list` | the list of games in the README of flisk-sh/awesome-browser-games, from its catalog (added 2026-12-28, [ADR 3 there](https://github.com/flisk-sh/awesome-browser-games/blob/main/docs/adr/0003-the-readme-is-an-awesome-list-written-from-the-catalog.md)) |
| `tool-list` | the list of tools in the README of flisk-sh/awesome-devtools, from its branch `bot/readme` (added 2026-12-29, [ADR 4 there](https://github.com/flisk-sh/awesome-devtools/blob/main/docs/adr/0004-the-readme-is-a-list-people-can-join.md)) |

A change **gets a pull request of its own** when it can fail for a reason of that repository, or a person has to read it:

| Not in the batch | Why |
|---|---|
| every guard fixer (`gel/fix-*`) | edits product code or settings; one that fails must not hold the others, and one revert undoes it |
| `code-alerts` | written by GitHub's autofix, not by a rule |
| `endowment`, `bench-move`, `flisk-files`, `promote-mcp-server`, `promote-guards` | few repositories, or once |
| `open-source` | a missing licence, which can wait for the owner (added 2026-12-29, [ADR 0127](0127-gel-adds-what-an-open-source-repository-needs.md)) |
| `found` | a list repository takes new entries, not a file every repository shares ([ADR 0131](0131-what-ranker-finds-goes-into-the-lists-after-a-check.md)) |

A person merges `crawl-trap`, `promote-guards` and the drafts of `code-alerts`. GEL merges the rest.

- **`shared-files` is the one fixer without a job**: the `pin` change delivers it (added 2026-12-24,
  [ADR 0047](0047-a-fixer-without-a-job-names-the-producer-that-delivers-it.md)).
- **The batch goes first.** A producer's old job is a fallback: it stands back where the batch carries its change. The version has no
  old job any more: only the batch moves it ([ADR 0036](0036-one-job-moves-the-gel-pin.md)).
- **One page shows everything**: [`status.md`](https://github.com/flisk-sh/gel/blob/fix-report/status.md) on the `fix-report` branch,
  written from GitHub every 6 hours. It gives each change and each job a state by rule, with links to what needs a look.
- **`lib/jobs.mjs` is the register.** A test fails when a workflow, a producer, a fixer or an org branch is missing, so a new job
  cannot be added without appearing on the page.

## Alternatives

- Put the fixers in the batch too: fewer pull requests, but one red fixer holds eight good ones, and a revert takes all of them back.
- A page on gel.flisk.si: needs a deploy every 6 hours to stay true. A file on a branch needs none.
- An issue per broken job: the owner had 32 open issues in GEL that day. The morning list links the page instead.

## Consequences

- The tables above are the decision. The page is the truth about today.
- "Works" means that something merged and the last run passed. It does not say the change was a good one.
- Findings are known for public repositories only. Private repositories are counted and never named.
- The page costs about 80 API calls each time.
