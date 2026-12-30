# Metrics, loops and org view

How GEL decides when to block, how it measures a headline number, and the nightly loops around it. Start with the [README](../README.md) if you only want the guards.

## North star, measured

A north star number typed into a file proves nothing. `.github/workflows/north-star.yml` measures it on a schedule: it runs `north_star.measure`, stamps the date, the run link (`run`) and the commit, and pushes the result to the repo's `north-star` branch, with `history.jsonl` holding one line per run. The default branch is left alone, so the workflow needs only `contents: write` and no pull request. The `north-star` guard and `gel north-star` judge whichever is newer by `measuredAt`: the committed `result` file or the branch copy. Check out with `fetch-depth: 0` so the guard sees the branch.

When there is nothing to measure yet (too few visits for a rate), the command prints `{"skipped": "why"}` and exits 0: the run is green with a notice, and no number is written or published.

```yaml
# .github/workflows/north-star.yml in your repo
name: North star
on:
  schedule: [{ cron: "23 5 * * 1" }]
  workflow_dispatch:
concurrency: { group: north-star, cancel-in-progress: false }
jobs:
  measure:
    permissions: { contents: write }
    uses: flisk-sh/gel/.github/workflows/north-star.yml@<40-char gel commit> # vX.Y.Z
    with:
      gel_ref: <same commit>
      setup: npm ci   # optional: whatever the measure command needs first
    secrets:
      measure_secret: ${{ secrets.MY_API_KEY }}   # optional: the measure reads it as $MEASURE_SECRET
```

`measure_secret` is for a number that lives behind an API key, such as a site's analytics. It is set only on the measure step, so the setup command never sees it. Keep the key in a repository secret, never in the file.

A run that misses the target still publishes its number, then fails, so the red run says it missed.

## Endowment

The `endowment` guard (see [docs/endowment](endowment/README.md)) reads `docs/endowment.json`: the result of a real, logged-out visit of the landing page, stale after `max_age_days` (default 30). A scheduled run keeps it fresh. For the repos in [docs/endowment/pilots.json](endowment/pilots.json), the `Ensure endowment` workflow adds the config and this caller by pull request:

```yaml
name: Endowment
on:
  schedule:
    - cron: "41 5 * * 1"
  workflow_dispatch:
permissions:
  contents: read
concurrency:
  group: endowment
  cancel-in-progress: false
jobs:
  measure:
    permissions:
      contents: write
    uses: flisk-sh/gel/.github/workflows/endowment.yml@<40-char gel commit> # vX.Y.Z
    with:
      gel_ref: <same commit>
```

The run is `gel endowment --publish`. It pushes `docs/endowment.json` and one `history.jsonl` line to the `endowment` branch. The default branch stays untouched. A page that keeps nothing still publishes its visit, and the run passes with a warning: the guard reports the finding, and the run fails only when nothing could be measured or published.

## Run record

Each run appends one JSON line to `gel-record.jsonl`: repo, commit, lane, each guard's result, its first 10 findings and the time. That record is how you decide to promote a guard.

## Org view: Cilytics

[Cilytics](https://cilytics.flisk.si/) ([flisk-sh/cilytics](https://github.com/flisk-sh/cilytics)) shows GEL across a whole org or user account. It finds the newest completed run of each repo's workflow named `GEL` (or a file called `gel.yml`), reads `gel-record.jsonl` from its `gel-record` artifact, and shows which repos run GEL, the guard findings and what is blocked. Keep that workflow name and artifact name, or the repo shows as "GEL not installed". Cilytics also shows each guard's own quality score (recall, precision, false blocks) from `scores.json`, the published result of `gel selftest`; regenerate it with `node bin/gel.mjs selftest --json > scores.json` when a guard changes (a test fails if it is stale).

## Metrics and the flywheel

```bash
node bin/gel.mjs metrics records/*.jsonl --labels docs/gel-labels.json
```

Per guard: runs, fail rate, precision from your labels (`[{guard, file, line, verdict: "real" | "false"}]`), and advice:

- **promote** to block after 20 runs, 5 labelled findings and 95% precision;
- **demote** a blocking guard on a labelled false alarm;
- **hold** otherwise. It never promotes on an unknown precision.

Every false alarm is listed as a hard case to add to the guard's `cases.json`. Overall it reports first-pass share, blocked runs and p50/p95 time. GEL only advises: a person edits `docs/gel.json`, and that edit is lane C.

### Promote and demote

```bash
node bin/gel.mjs promote gel-record.jsonl --labels docs/gel-labels.json [--write]
```

Turns the `gel metrics` advice into a change of `docs/gel.json`: a guard advised to **promote** goes from `report` to `block`, a blocking guard advised to **demote** goes back to `report`, nothing else is touched. Without `--write` it only prints the proposal as a table. It warns when the file has `mode: "report"`, because that keeps every guard advisory. Editing `docs/gel.json` is lane C, so a person approves the PR; GEL never changes the level on its own. `.github/workflows/promote.yml` runs `scripts/promote-pr.mjs` each Monday: it gathers the repo's last 50 `gel-record` artifacts, runs the command above and opens one PR (branch `gel/promote-guards`, one open at a time) when a guard should change. It honours the `GEL_PAUSE` kill switch and, like the flywheel, only opens the PR when the secret `GEL_AUTOFIX_GITHUB_TOKEN` exists; promotion needs labelled findings in `docs/gel-labels.json`, so until someone labels findings every guard holds.

### Fix PRs

```bash
node bin/gel.mjs fix pinned-actions --root path/to/repo   # pins what the guard reports, then re-scores
node scripts/autofix.mjs --max 5 [--dry-run]             # the nightly loop over the repos Cilytics lists
```

The merge job (`lib/merge-green.mjs`, [ADR 0038](adr/0038-the-merge-job-lands-the-autofix-pull-requests.md)) lands an autofix pull request once every check on it is green, one per repository and ten per run; the autofix goes on to the next repository without waiting, and its code-scanning and config fixers run four times a day. `mcp-server` still merges its own.

`gel fix` edits only the lines the guard reports, then runs every guard again over the whole tree. It exits 0 only when the target guard dropped, no other guard rose, and only workflow or action files changed. `.github/workflows/autofix.yml` runs the loop each night and opens at most 5 PRs a night and never more than 3 loop PRs open at once (`--wip`), so unmerged work stops new work (branch `gel/fix-pinned-actions`). A loop PR merges only when every check on it is green (not GitHub auto-merge, which waits for required checks alone), and fixed JS or TS files are formatted with the repo's own biome first. Four fixers rewrite code-scanning alerts by a fixed rule (`lib/fix-codescan.mjs`, job `code-scanning`, branches `gel/fix-<guard>`): `install-ignore-scripts` (githubactions:S6505, and S8543 on the same line), `frozen-install` (githubactions:S8543), `docker-hardening` (docker:S6505, S8543, S6471; it merges itself only after the loop built every changed image) and `html-sanitization` (CodeQL js/incomplete-sanitization, js/incomplete-url-substring-sanitization). The loop finds repos by their open alerts of those rules (`ALERT_RULES` in `lib/fixers.mjs`) as well as on Cilytics. A third fixer, `crawl-trap` (`gel fix crawl-trap`, branch `gel/fix-crawl-trap`), flips `Allow: /prefix` to `Disallow: /prefix` on the line the guard names, in a robots.txt or in the source string a Worker serves. Its PR is **not** auto-merged: it changes what crawlers may read, so a person merges it, or closes it and lists a bounded prefix in `crawl_trap.allow`. Kill switch: set the repository variable `GEL_PAUSE` to `1` (or run with `GEL_PAUSE=1`) and the run exits without touching anything. It writes with the flisk-gel GitHub App (secrets `GEL_APP_ID` and `GEL_APP_PRIVATE_KEY`, which flisk-sh/secrets owns and copies here; see its `AGENTS.md`), through `.github/actions/gel-token`, or while the App is not set up with the personal `GEL_AUTOFIX_GITHUB_TOKEN`; with neither the run is a dry run. Every fixer, the files it may touch and whether its PRs merge themselves are listed once, in `lib/fixers.mjs`.

A fixer for `workflow-checkout-safety` (`gel fix workflow-checkout-safety`, branch `gel/fix-workflow-checkout-safety`, job `workflow-checkout-safety` in `autofix.yml`, auto-merged, also run on failing PRs) makes privileged checkouts safe where the rewrite keeps the workflow's behavior: it adds `persist-credentials: false` unless a later step of the job runs `git push`/`pull`/`fetch`, and in a `workflow_run` job whose `if:` already requires `workflow_run.event == 'push'` it drops `ref: ${{ github.event.workflow_run.head_sha }}` and adds `github.event.workflow_run.head_sha == github.sha` to the `if:`, so the same commit is deployed and a run overtaken by a newer push is skipped. A pull request's own code is never rewritten; it stays a finding.

A fifth fixer, `directory-policy` (`gel fix directory-policy`, branch `gel/fix-directory-policy`, job `directory-policy` in `autofix.yml`), rewords plugin text the Claude plugin directory would hold for a person. It edits only plain prose in a plugin's `skills/`, `commands/`, `agents/` and README (HTML character codes, `robots.txt`-style file names, example addresses, snake_case tool names in code format, link syntax) and leaves fenced code, install commands, packages, hooks, options and real addresses alone, listing them in the PR. It is idempotent, its PRs merge themselves, and `gel-fix` runs it on a failing pull request too. Targets: every org repo with a `.claude-plugin/plugin.json` (code search) or with findings on Cilytics.

A `privacy-page` fixer (`gel fix privacy-page`, branch `gel/fix-privacy-page`, job `privacy-page` in `autofix.yml`) writes or refreshes `PRIVACY.md` for public Worker repos (GEL, a `wrangler.toml`, no privacy page) from facts it finds in the repo, and only those; it never touches a `PRIVACY.md` a person wrote, and keeps the words a person added to a page of its own. Its PRs are drafts that wait for the owner ([ADR 0058](adr/0058-a-privacy-page-keeps-a-persons-words-and-changes-only-with-the-owners-yes.md)).

A fourth fixer, `mcp-server` (`gel fix mcp-server`, branch `gel/fix-mcp-server`), keeps MCP servers verifiable. It probes a missing or stale `docs/bench/mcp-probe.json` again, takes a list out of `capabilities` that nothing answers, and has a model write missing tool titles, short descriptions and annotations from the tool's own code (`FLISK_INFERENCE_KEY`, else `ANTHROPIC_API_KEY`). It finds its repos on Cilytics and by code search for `mcp_server` in `docs/gel.json`, skips a repo whose last deploy failed or that has an open "GEL reverted an MCP fix" issue, and its PRs **are** auto-merged where GEL can check the live server afterwards: the repo declares `mcp_server.url` and its committed probe got through `initialize`. Anywhere else (no URL, never probed, or a server behind a key that answers 401) the PR waits for a person and says why. Every hour `scripts/mcp-verify.mjs` checks the merged ones: it waits for the deploy of the merge commit, probes the live server, and when a step that passed before now fails (or the deploy failed) it opens GitHub's revert of the PR, auto-merges it and files that issue.

The config fixers (`lib/fix-config.mjs`, [ADR 0024](adr/0024-config-gaps-are-fixed-by-rule-in-the-autofix-loop.md)) write one known setting, in the `code-scanning` matrix of `autofix.yml`. `dependabot-config` (branch `gel/fix-dependabot-config`) writes `.github/dependabot.yml` when it is missing and otherwise adds the entries it lacks: one per ecosystem, pointed at the folders that hold a lockfile, monthly, one grouped pull request at a time, no majors, and never the GEL pins. It never edits an entry a person wrote, and leaves an unknown shape, a binary `bun.lockb` or an ecosystem in more than 20 folders for a person. Not run on pull requests. `workflow-timeouts` adds `timeout-minutes: 60` to a job that has none, and checks that the workflow reads the same apart from that key; a job on a self-hosted runner, or with a step limit of an hour or more, is left for a person. `package-metadata` ([ADR 0033](adr/0033-package-files-state-the-license-and-repository-they-have.md)) adds the `license` the root LICENSE file states and the `repository` the package lives in; `engines`, `description`, templates, examples and packages with a licence file of their own are left for a person. `redundant-npm-install` ([ADR 0043](adr/0043-a-release-job-uses-the-npm-its-node-ships.md)) drops a release step that installs an npm the job's Node already ships, and the folder that held only that pin; a job that runs `npm ... --json`, `npm dist-tag` or an older Node is left alone. `wrangler-observability` turns on Workers Logs for errors and console lines, with `invocation_logs = false`; a config that mentions observability at all, a Pages project or a Worker with no code is left alone, and its pull requests merge themselves, but it does not run on someone else's pull request ([ADR 0025](adr/0025-worker-logs-are-turned-on-without-request-records.md), [ADR 0050](adr/0050-gel-merges-the-worker-logs-pull-requests.md)). It also points a JavaScript entry that reads a workspace member at `/` ([ADR 0027](adr/0027-gel-fixes-what-keeps-dependabot-pull-requests-open.md)).

`file-url-path` (branch `gel/fix-file-url-path`, same matrix, auto-merged, also run on failing pull requests) turns `new URL(X, import.meta.url).pathname` into `fileURLToPath(new URL(X, import.meta.url))` and adds the import. It edits tests too, because it reads code only and never the inside of a string ([ADR 0065](adr/0065-gel-fixes-code-that-a-review-comment-named.md)).

`event-key` (branch `gel/fix-event-key`, same matrix, auto-merged, also run on failing pull requests) turns `e.key.length` and `e.key.toLowerCase()` into `e.key?.` in a function that handles keys. A browser that fills in a saved value sends a key event without a `key`, and the page then threw. Nothing changes for an event that has one. A text that goes into a variable or a call is left for a person, because it would throw there instead ([ADR 0134](adr/0134-a-repaired-error-is-taught-to-gel.md)).

`path-split` (branch `gel/fix-path-split`, same matrix, auto-merged, also run on failing pull requests) turns `.split("/")` on a file path into `.split(/[\\/]/)`, so Windows gets the parts too. It only touches a value the file shows to be a path of the operating system, never a URL or a name such as owner/repo ([ADR 0136](adr/0136-what-a-reviewer-finds-on-windows-is-a-rule.md)).

`path-outside` (branch `gel/fix-path-outside`, same matrix, **not** auto-merged, not run on pull requests) turns `rel.startsWith("..")` on a result of `relative()` into a check for `..` or `..` and a separator, and imports `sep`. A person merges it, because the check then lets names such as `..assets` through ([ADR 0067](adr/0067-a-fix-to-a-path-check-waits-for-a-person.md)).

`mixed-words` (branch `gel/fix-mixed-words`, same matrix, auto-merged, not run on pull requests) changes a phrase that the glossary lists under `_Fix_:` into its term, "Log out" into "Sign out", where a person reads it. The same text as a translation key and in the tests changes with it. Names in code, addresses, other languages, and a text that the program compares or a data file holds stay for a person. It also moves a page to its one address, from the table "Page addresses" in the glossary: the route takes the new address beside the old one, links and tests use the new one, and a test written by GEL holds both ([ADR 0131](adr/0131-gel-moves-a-page-to-its-one-address.md)). It finds its repositories by code search for those phrases and old addresses. A new automatic fix is one line in the [shared glossary](https://github.com/flisk-sh/.github/blob/main/docs/GLOSSARY.md) ([ADR 0129](adr/0129-gel-changes-the-words-a-person-reads.md)).

`main-input-autofocus` (branch `gel/fix-main-input-autofocus`, same matrix, auto-merged, not run on pull requests) puts `autofocus` on the box right under a page's title, so a visitor can type at once, and brings a test. A page that already puts the cursor somewhere, a box that holds a value, and one that asks for an email stay as they are. React pages are read by the `Site watch` instead, and the cloud fixer repairs those ([ADR 0130](adr/0130-a-page-opens-with-the-cursor-in-its-main-box.md)).

`stale-lockfile` (branch `gel/fix-stale-lockfile`, same matrix, auto-merged, not run on pull requests because Bun asks the registry) lets Bun write a `bun.lock` again that is behind its package.json. Nothing is installed and package.json is never changed. A lockfile is put back when Bun fails, when it would still differ, when its format version would change, or when a folder with its own lockfile uses packages of this repository ([ADR 0071](adr/0071-a-stale-lockfile-is-written-again-by-bun.md)).

`dependabot-lockfile` (branch `gel/fix-dependabot-lockfile`, same matrix, auto-merged, not run on pull requests) turns an `npm` entry of `.github/dependabot.yml` into `bun` where the only lockfile is `bun.lock`. It is the one word that `dependabot-config` leaves alone. An entry that also reads other folders, or a folder that a `bun` entry reads already, is left for a person ([ADR 0126](adr/0126-gel-repairs-what-was-repaired-by-hand.md)).

`security-txt-expiry` (branch `gel/fix-security-txt-expiry`, same matrix, **not** auto-merged, not run on pull requests) writes a new `Expires:` date, the first day of a month and less than a year ahead. A person merges it after a look at the contact ([ADR 0072](adr/0072-a-person-renews-the-security-contact.md)).

**A new rule starts in two repositories.** Until a fixer's pull requests merged as GEL opened them in two repositories, `scripts/autofix.mjs` keeps at most two of them open ([ADR 0075](adr/0075-a-new-rule-is-tried-in-two-repositories-first.md)). The run's log says which fixer is on trial.

**A code fix is checked before it opens.** For a fixer marked `checked` in `lib/fixers.mjs`, the loop runs the repository's own `build`, `lint` and `test` (or the `verify` commands of `docs/gel.json`) in a container without any token ([ADR 0076](adr/0076-a-code-fix-runs-the-repositorys-own-checks-before-it-opens.md)). A step that passes without the fix and fails with it stops the pull request and raises the stuck issue. Committed build output is written again and goes along, and a person merges that one.

**Every job on one page.** [status.md](https://github.com/flisk-sh/gel/blob/fix-report/status.md) says for each GEL job whether its changes go in the batch, whether it works, and which pull requests to look at. `lib/jobs.mjs` is the list it is made from; a test fails when a workflow, a batch producer or a fixer is not in it ([ADR 0039](adr/0039-what-goes-in-the-batch-and-one-page-that-shows-every-job.md)).

`.github/workflows/fix-report.yml` counts each night what every fixer found, proposed, merged, got right the first time ([ADR 0074](adr/0074-the-fix-report-counts-rework.md)), had closed and had reverted over 30 days, and how its findings moved in 7 days. The result is `fix-report.md` on the [`fix-report` branch](https://github.com/flisk-sh/gel/blob/fix-report/fix-report.md): numbers only, no repository names. Locally: `node scripts/fix-report.mjs`.

`.github/workflows/pr-causes.yml` counts each Monday why pull requests in the public repos got stuck: which CI step failed in how many of them, and which file conflicts ([ADR 0028](adr/0028-a-cause-that-blocks-several-pull-requests-is-fixed-at-its-source.md)). A step that only failed because an earlier job did is left out. The table is `pr-causes.md` on the `pr-causes` branch. A cause in 3 or more pull requests that a file per change or a check before the push would end becomes an issue here, at most 3 new ones a week, closed by the job when the cause is gone or, for a step, when it has not failed for 7 days. Locally: `node scripts/pr-causes.mjs --only <repo>`.

### Factory metrics

```bash
node bin/gel.mjs factory --repo flisk-sh/gel --limit 100   # or: gel factory prs.json [--json]
```

The north star of the software factory: **human touch points per merged PR** (lower is better), with the share of PRs that took none and lead time (p50, p90). A touch point is one thing a person did: opening the PR by hand, each human review or comment, each human commit pushed after it opened, and merging it by hand (auto-merge is not a touch). A PR from a loop (branch `gel/...` or a bot author) costs nothing to open. It reads merged PRs through `gh`; nothing is written.

## Keeping pins current

`.github/workflows/batch.yml` moves the GEL pin in every flisk-sh repo to the newest green `main` commit: in `gel.yml` and, where the repo has them, in the `gel-fix.yml` and `endowment.yml` callers. It runs every 6 hours (waiting for gel's own selftest and GEL checks first), not on every push, so merges are batched. It opens one PR per repo on `gel/batch`, with GEL's other changes for that repo, and the merge job merges it. No other job moves the pin ([ADR 0036](adr/0036-one-job-moves-the-gel-pin.md)). Under `"mode": "block"`, guards new to a repo are listed as `"report"` so a bump never turns CI red by itself. Kill switch: the repository variable `GEL_PAUSE`. Details and manual runs: [AGENTS.md](../AGENTS.md).

## Morning list

`.github/workflows/needs-you.yml` runs each morning and rewrites one issue in this repository, "Needs you: the morning list" ([ADR 0034](adr/0034-what-waits-for-the-owner-is-one-issue.md)): our draft and held pull requests, issues labelled for the owner, contributors' pull requests that are ready for review, and GEL's open alarms with the same alarm in many repositories as one line. It reads public repositories only and closes the issue when nothing is left. Dry run: `node scripts/needs-you.mjs`. A claude.ai cloud task that missed two runs gets an issue of its own from the schedule watchdog ([ADR 0069](adr/0069-a-cloud-task-that-misses-two-runs-is-a-fault.md)).

## Nightly meta-eval

`.github/workflows/meta-eval.yml` runs every night: the selftest (recall and precision per guard), then the bench, then `docs/bench/check.mjs`, which fails if any guard catches fewer planted defects or raises more findings on clean repos than `docs/bench/baseline.json`. Changing the baseline is lane C.

## Release gate and deploy health

The shared [flisk-sh/.github](https://github.com/flisk-sh/.github) workflows cover the stages after GEL: `release-gate.yml` waits for every check on the release commit and fails on a red or missing required one, and `deploy-health.yml` checks the deployed URL. The `flisk-release` starter wires both around a publish job.

## Fix a failing pull request (opt in)

The shared `gel.yml` only reads, so a failed guard turns CI red and stops there. A repo can opt in to `gel-fix.yml` (caller: `templates/gel-fix-caller.yml`): when a pull request **from the same repository** fails a guard GEL can fix (`pinned-actions`, `sonar-patterns`, `crawl-trap`), `scripts/fix-pr.mjs` runs those fixers on the PR branch and pushes **one commit** (`fix(gel): ... [gel-fix]`) to it. It edits only files the pull request already changes: a defect elsewhere in the tree is left for the nightly loop, so the PR never grows by code it did not touch. It pushes with the secret `GEL_AUTOFIX_GITHUB_TOKEN` (contents: write), because a commit pushed with the job's own token starts no workflow and CI would never run again on the fix; without the secret it reports and stops. It never runs on a fork, and it is safe to repeat: the commit starts the job again, the fixers find nothing better, and nothing is pushed. Kill switch: repository variable `GEL_PAUSE=1`. Dry run: `node scripts/fix-pr.mjs --base <sha> --repo owner/name --dry-run`.

A daily `mcp-promote` job (`scripts/mcp-promote.mjs`) keeps each MCP repo's `docs/bench/mcp-probe.json` fresh (a self-merging PR two days before it goes stale) and, once `mcp-server` has had no finding in any run on the default branch for 7 days, the guard passes on today's tree and GEL neither reverted nor got stuck on a fix there, opens a self-merging PR that makes it block. In a `mode: "report"` repo that PR adds `"enforce": ["mcp-server"]`, so only this guard blocks. A promotion is proposed once: closing or undoing it is the repo owner's choice.

`.github/workflows/pr-conflicts.yml` runs every 30 minutes and on each push to main: every open pull request in the org that conflicts with its base (same repository, not a draft) gets the base merged in and pushed (`scripts/pr-conflicts.mjs`). `package.json` is merged by key (the higher version wins when both bumped it). A rate limit or an outage is tried again on the next run. Two sides that only added lines keep both; anything else is resolved by the Flisk model one hunk at a time and refused when it does not parse or drops most of a side. `bun.lock` and `package-lock.json` take the base side and are locked again (install scripts off). Workflows, other lock files and delete/modify conflicts are left, with one comment per head commit. Auto-merge is turned off on a resolved PR whose base has no required check.

## Dependabot alerts

The batch's `dependabot-alerts` producer ([batch-branch.md](batch-branch.md), [ADR-0013](adr/0013-dependabot-alerts-are-fixed-in-the-lockfile.md)) reads the org's open Dependabot alerts every 6 hours and puts the fix (a lockfile update, or a bare package.json range raised to the patched version with its bun.lock or package-lock.json regenerated) on `gel/batch`, in public and private repos. `Fix Dependabot alerts` (`scripts/dependabot-alerts.mjs`) is the fallback, three times a day, on `gel/dependabot-alert`. The merge-green job merges both. Alerts it cannot fix are listed with the reason. Dry run: `gh workflow run "Fix Dependabot alerts" -R flisk-sh/gel -f dry_run=true`.

## The checks that may go

`Keep report` (`scripts/keep-report.mjs`, monthly) reads the run records of every repository and writes `keep-report.md` on the `keep-report` branch: where each check applied, what it found, and which were quiet for 90 days or wrong too often. It proposes only; a person removes a check ([ADR 0090](adr/0090-a-monthly-report-names-the-checks-that-may-go.md)).
