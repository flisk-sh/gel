# GEL: Guard, Eval, Loop

GEL is a GitHub Action and a command line tool that runs its checks (guards) on every pull request. They catch what AI coding agents and tired people ship by mistake: a leaked key, an unpinned action, a workflow with an open token, a PR that says "all tests pass" while a check is red, an edited migration, a breaking API change.

It is plain Node with no dependencies, no model and no network. It starts in report mode for most guards (a few block by default, see below), so little blocks until you promote a guard. This repo scans in about 0.1 s.

What GEL is doing across flisk-sh right now, job by job: [status page](https://github.com/flisk-sh/gel/blob/fix-report/status.md), written again every 6 hours.

## Quick start

Add it as a step in a workflow you already have:

```yaml
- uses: actions/checkout@v4   # pin it to a SHA; GEL will tell you
  with: { fetch-depth: 0 }
- uses: flisk-sh/gel@v1.12.0
```

Or run it on a folder, with no GitHub involved:

```bash
git clone https://github.com/flisk-sh/gel && cd gel
node bin/gel.mjs run --root /path/to/your/repo
```

It prints a table of the guards with findings and their level, one line that counts the rest (`58 passed, 23 do not apply`; `--all` lists them), then the first findings of each. A guard with nothing to look at, such as a Docker guard in a repository without a Dockerfile, does not apply and is never counted as a pass. Most guards are in `report` mode until you say otherwise. Four block with no config: `secret-scan`, `conflict-markers`, `public-env-secrets` and `workflow-permissions`. Set one to `report` or `off` in `docs/gel.json` to opt out, or set `"mode": "report"` to keep everything advisory.

`node bin/gel.mjs init --root /path/to/your/repo` writes the workflow and `docs/gel.json`. A new repository starts in `report` mode: GEL shows what it finds and blocks nothing. To turn blocking on, change `"mode"` to `"block"` in that file, or run `init --mode block`. Flisk's own repositories start in `block` mode.

Pin to a tag or a commit if you want a fixed version. `@v1` is a moving tag that follows `main`, so it picks up new guards without a change on your side.

### Other ways to run it

**As a whole job**, `.github/workflows/gel.yml`. Pass `gel_ref` as well, so the guards run from the same version as the workflow.

```yaml
name: GEL
on: [pull_request, push]
permissions: { contents: read }
jobs:
  gel:
    permissions: { contents: read, checks: read, pull-requests: read }
    uses: flisk-sh/gel/.github/workflows/gel.yml@v1.12.0
    with: { gel_ref: v1.12.0 }
```

### Settings from CI inputs

The action and the reusable workflow take the same optional inputs, so a repo can set GEL up without `docs/gel.json`, or change it for one workflow:

| Input | Value |
| --- | --- |
| `mode` | `report` or `block`; overrides `mode` in the file |
| `block`, `report`, `off` | guard names, separated by commas, spaces or newlines |
| `config` | a JSON object with any `docs/gel.json` keys |

```yaml
    uses: flisk-sh/gel/.github/workflows/gel.yml@<sha>
    with:
      gel_ref: <sha>
      mode: block
      off: "dead-links, ice-score"
      config: '{"ignore": ["vendor/**"]}'
```

- Order: `config` is merged over the file (objects merge key by key, arrays and single values replace), then `mode` replaces the mode, then `block`, `report` and `off` set those guards. The three lists win over everything, including `"mode": "report"`.
- `config` follows the same level rules as the file. Without a `mode`, a guard listed as `"block"` under `"guards"` only reports (except the guards that block by default, which keep blocking), so set `mode` too or use the `block` input.
- The run fails on an unknown guard name or `config` key, a guard in two lists, a bad mode or level, or a `config` that is not a JSON object.
- The run prints which inputs apply, the whole `config` value, and every guard whose level differs from what the file alone gives, marking the lowered ones. The run record keeps the same under `inputs`.
- **The pinned commit must contain this feature, in both `uses` and `gel_ref`.** An older engine ignores the inputs without a word.
- Locally the same settings are the env vars `GEL_MODE`, `GEL_BLOCK`, `GEL_REPORT`, `GEL_OFF` and `GEL_CONFIG`.

**Across an org**, one pull request per repo (needs `gh` signed in):

```bash
node scripts/rollout.mjs --org your-org            # dry run
node scripts/rollout.mjs --org your-org --apply
```

**Fixing a failing pull request**: opt in with `templates/gel-fix-caller.yml`. When a pull request from the same repo fails `pinned-actions`, `sonar-patterns`, `crawl-trap` or `workflow-checkout-safety`, `gel-fix.yml` pushes one fix commit to the PR branch, touching only files the PR already changes (details in [docs/loops.md](docs/loops.md)). The shared GEL workflow stays read-only.

**Keeping pins current**: the `Batch org changes` workflow runs every 6 hours, so merges are batched. It waits for gel's own checks on the new commit, then opens one PR per repo, which the merge job lands by itself once every checks pass. Each PR moves the pin in `gel.yml` and, where the repo has it, `gel-fix.yml` (both `uses` and `gel_ref`) to the newest `main` commit whose `selftest` and GEL checks passed. The next run updates that PR instead of opening another. In a repo with `"mode": "block"`, guards that did not block at the old pin go into `docs/gel.json` as `"report"`, so a bump never turns CI red by itself. It runs with the `GEL_AUTOFIX_GITHUB_TOKEN` secret, which needs write access to contents, pull requests and workflows. Set the variable `GEL_PAUSE` to 1 to stop it. To run it by hand: `node scripts/bump-pins.mjs --org your-org [--only a,b] [--sha <full sha>] [--apply]`.

**Every Worker deploys**: the `Ensure deploy workflow` workflow runs daily. A public Worker repository without a deploy gets the shared one from flisk-sh/.github, unless an automatic release could do harm there. One self-merging PR per repo on `gel/deploy-workflow`. Dry run: `node scripts/deploy-workflow.mjs [--only a,b]`.

**CI skips what cannot change**: the `Trim CI` workflow runs daily. In every repo, a workflow that calls the shared tests, CodeQL or dependency review from flisk-sh/.github skips a PR whose files are only `.github/workflows/gel*.yml`, `.github/workflows/endowment.yml` or `docs/gel.json`, so a pin bump runs the GEL guards alone. Each `pull_request` workflow without a concurrency group gets one per PR that cancels the run for the previous commit. One self-merging PR per repo on `gel/ci-trim` ([ADR 0015](docs/adr/0015-ci-minutes-are-spent-in-batches.md)). Dry run, which also lists every workflow it leaves alone and why: `node scripts/ci-trim.mjs --max all`.

**Deploys prove new tokens**: the `Ensure deploy event` workflow runs daily. It makes every deploy workflow that reads `CLOUDFLARE_API_TOKEN` also run on `repository_dispatch` `deploy-token-rotated`, which flisk-sh/secrets sends after it stores a new token. One self-merging PR per repo on `gel/deploy-event`. Dry run: `node scripts/deploy-event.mjs [--only a,b]`.

**Reviewers on every PR**: the `Ensure reviewers CODEOWNERS` workflow runs daily. It makes `@flisk-sh/reviewers` a code owner in every public repo that runs GEL, so GitHub asks that team to review each new PR. It opens one PR per repo on `gel/codeowners`, with auto-merge on, and skips repos where the team has no write access. To run it by hand: `node scripts/codeowners.mjs [--only a,b] [--team @org/team] [--apply]`.

## Results

Bench on 30 public repos (11,350 files) and 231 real pull requests:

| | With GEL | Their own CI today |
| --- | --- | --- |
| Leaked keys caught (5 formats, planted) | 150 / 150 | 1 of 30 repos scans for keys |
| Unpinned actions caught (planted) | 90 / 90 | 3 of 30 repos check pins |
| Open workflow token caught (planted: no `permissions`, `write-all`, fork head under `pull_request_target`) | 90 / 90 | 3 of 30 repos audit workflow permissions |
| Broken repo links caught (planted) | 90 / 90 | 1 of 30 repos checks links |
| PRs that said green while a check was red | 35 of 231 flagged | 0 of 30 repos check this |
| Findings on clean repos | secrets 0; workflow-permissions 45 in 18 of 30 repos, 5 of 5 read by hand real; dead links 16 of 21 not real | |

Planted defects are ones the bench inserted itself, so "caught" measures recall on known cases, not on the wild. Method, limits and what GEL misses: [docs/bench/README.md](docs/bench/README.md). Raw numbers: [docs/bench/results.json](docs/bench/results.json).

## What it catches

**Core** is for everyone. A **house** is what one organisation wants on top of it: its own checks, levels and values. The only one so far is Flisk's, and it runs in the repositories of `flisk-sh`. In
any other repository its checks are off, unless `docs/gel.json` names one under `"guards"` or takes the whole house with `"house": "flisk"` ([ADR 0082](docs/adr/0082-guards-are-split-into-core-and-house.md), [ADR 0087](docs/adr/0087-how-a-repository-gets-its-house.md)).

The name of a guard stands for its checks in `"guards"`, `"enforce"` and the CI inputs, so `{"guards": {"workflow-safety": "block"}}` is one line for seven of them; a check named next to it wins ([ADR 0089](docs/adr/0089-a-guards-name-stands-for-its-checks.md)).

**A house of your own** is one file of data, `docs/house.json`: files that must exist, text that must or must not be in files, values, and what blocks. A pull request is judged by the file on its base branch ([ADR 0091](docs/adr/0091-a-house-of-your-own-is-one-file-of-data.md)).

```json
{ "rules": [{ "exists": "CODEOWNERS" }, { "files": "src/**", "mustNot": "console.log", "why": "use the logger" }], "block": ["house-rules"] }
```

<!-- gel:guards -->
**Core**: 20 guards with 91 checks

| Guard | Finds |
| --- | --- |
| Secrets | `secret-scan` AWS, GitHub, Anthropic, OpenAI, Stripe, Slack keys and private key blocks<br>`public-env-secrets` A secret-named variable the bundler ships to the browser |
| Honest pull requests | `done-without-green` The PR says all checks pass while one is red<br>`said-untested` The pull request says itself that it was not tried<br>`stale-base` The branch predates a change to CI or scoring on main<br>`checks-green` Another check on the last commit is red or misconfigured |
| Workflow safety | `pinned-actions` Another org's action used by tag instead of a commit SHA<br>`workflow-permissions` No token scope, write-all, or a fork's code under pull_request_target<br>`workflow-timeouts` Jobs with no timeout-minutes, so a hang runs six hours<br>`curl-https-only` curl calls that do not force HTTPS<br>`workflow-checkout-safety` Checkouts that keep credentials or fetch the PR head in a risky trigger<br>`workflow-job-permissions` Write scopes granted to the whole workflow<br>`workflow-pipe-to-shell` curl piped into a shell in a workflow |
| Installs | `frozen-install` Installs that can drift from the lockfile<br>`stale-lockfile` A bun.lock behind its package.json<br>`install-ignore-scripts` Package installs in CI that still run lifecycle scripts<br>`workflow-global-install` Global installs in CI with scripts on or no fixed version<br>`redundant-npm-install` A release job that installs an npm its Node already ships<br>`shell-install-scripts` Shell scripts that install packages with lifecycle scripts on |
| Leftovers | `conflict-markers` Git conflict markers left in a file<br>`bidi-chars` Hidden direction characters that make code read differently<br>`debug-statements` A debugger, dump or print left in shipped code |
| Tests | `tests-with-change` Product code changed and no test did<br>`browser-tests-run` Browser tests that no pull request runs<br>`change-verified` The project's own install, build and test did not pass<br>`perf-budget` A named benchmark got worse than its budget<br>`risk-history` A touched file with a history of trouble<br>`repeat-fix` A repeat fix on a file that adds no new test |
| Migrations | `migrations-append-only` A migration already on main was edited, renamed or deleted |
| API | `api-contract` An OpenAPI change that breaks an existing client<br>`api-spec` An API with no OpenAPI file, or one that leaves out what a program needs<br>`api-version` A new API whose addresses carry no version<br>`api-key` A key or password that travels in the address of an API<br>`api-errors` Errors that look different from call to call, or don't say when to come back<br>`api-shape` A new API that mixes two styles of names, or answers with a bare list<br>`api-sunset` A deprecated call of an API that does not say when it ends<br>`api-routes` An API description that no test compares with the routes |
| Decisions | `adr-required` A sensitive path changed with no decision record |
| Repo basics | `dead-links` Links to files that are not in the repo<br>`repo-health` No LICENSE, SECURITY, CONTRIBUTING or CODEOWNERS<br>`dependabot-config` An ecosystem in use that Dependabot does not cover<br>`package-metadata` A package.json without license, engines, description or repository<br>`env-example-parity` Code reads a variable the .env.example does not list<br>`security-txt-expiry` A security contact that is about to expire<br>`house-rules` A rule of your own house is not kept |
| Docker | `docker-hardening` Dockerfiles that run install scripts, copy everything or run as root<br>`docker-env-secret` Secrets set with ENV or ARG in a Dockerfile<br>`docker-pip-binary` pip install in a Dockerfile that can run setup scripts |
| Code safety | `sonar-patterns` Bash tests and regexes that SonarCloud flags<br>`log-injection` Log calls that print unchecked outside input<br>`os-command-path` Commands that PATH picks, by bare name<br>`js-regex-backtracking` Slow backtracking regexes in JavaScript files<br>`html-sanitization` Tag filters and URL checks that are easy to get around<br>`hardcoded-ip` IP addresses written into the code<br>`cleartext-url` Unencrypted HTTP URLs in code and workflows<br>`insecure-random` Predictable random numbers where a secret may be needed<br>`public-tmp-dir` Fixed paths in the shared temp directory |
| Code traps | `vite-client-types` Vite TypeScript apps with no vite/client types<br>`file-url-path` File paths that break in a folder with a space<br>`path-outside` Path checks that refuse names like ..assets<br>`unread-page` Check lists read only one page long |
| Release | `release-integrity` A release with no changelog entry, red check or checksums<br>`deploy-delivered` A deploy workflow that can go green without deploying |
| Merge queue | `queue-merge-group-parity` A required check that does not run on merge_group<br>`queue-cost-budget` A wide merge_group matrix that reruns everything<br>`queue-main-duplicates` The commit the queue tested is tested again on main<br>`queue-required-satisfiable` A required check or rule that can never be satisfied |
| Site | `worker-site-hygiene` Too many fonts, no touch icon, or a page over its byte budget<br>`html-a11y-basics` No main landmark, skip link or labelled controls<br>`seo-meta` A page with no title, description, canonical or social tags<br>`site-files` No robots.txt, sitemap or llms.txt<br>`legal-pages` No privacy policy, terms or contact address<br>`sri-integrity` Script and style tags from other hosts with no integrity hash<br>`third-party-hosts` Fonts, styles and scripts loaded from another company's host |
| Landing page | `five-second-test` The first screen needs more than five seconds to understand<br>`cta-label` The first button says nothing about what you get<br>`click-map` Measured clicks show a dead button or a missed target<br>`input-in-viewport` The first input is below the fold on a phone<br>`grasp` A README or description a newcomer cannot repeat back |
| Cloudflare Workers | `worker-request-budget` A Worker eating the 100,000 requests a day free limit<br>`crawl-trap` robots.txt invites crawlers into pages proxied from another API<br>`crawl-loop` A page links to its own search with words from the page, so a crawler never runs out of links<br>`wrangler-observability` Production Worker logs are switched off<br>`worker-date` Workers with an old compatibility date |
| Agents | `gitattributes-eol` Line-ending rules that break the plugin directory<br>`agent-readiness` llms.txt promises an MCP server the site does not describe<br>`agent-surface` The JSON-LD, llms.txt or trust pages an agent reads are missing or hollow<br>`mcp-server` MCP servers that directories cannot verify<br>`directory-policy` Plugin text the Claude plugin directory would hold back |
| AI | `model-deprecation` A hardcoded model id a provider is retiring<br>`llm-surface` Every prompt and outside text that reaches a model, tracked |

**House: Flisk**: 3 guards with 11 checks

| Guard | Finds |
| --- | --- |
| Flisk: delivery | `shared-ci` A flisk-sh deploy or release that skips the shared CI<br>`shared-files` A file shared between repos was pasted or edited by hand and drifted from its source |
| Flisk: site | `next-cta` No single, marked next action<br>`shared-legal-pages` A Flisk site with its own privacy, terms, about or contact page<br>`site-chrome` A Flisk page without the shared header<br>`privacy-page` A Worker with no privacy page, or a stale one |
| Flisk: product | `status-declared` No declared status and owner, or an active repo gone quiet<br>`north-star` The one headline metric is missing, stale or not met<br>`product-brief` What, who, why, how, where, when: unanswered or without a number<br>`ice-score` An ICE table whose scores or math do not hold up<br>`endowment` A logged-out visitor gets nothing of their own, or it is gone on return |
<!-- /gel:guards -->

`gel grade` grades `click-map`, `ice-score` and `product-brief` as bad, passed, good, high or super high. [`e2e/README.md`](e2e/README.md) gives the thresholds and shows which grades have a real example.

The exact rules, options and edge cases for every guard are in [docs/guards.md](docs/guards.md). `migrations-append-only`, `api-contract`, `tests-with-change`, `adr-required` and `stale-base` compare a PR with its base, so a push scan passes them.

## Configure

Optional. GEL runs on any repo without a config file, with every guard in `report` mode. To tune a guard or promote it to `block`, add `docs/gel.json` (or pass [CI inputs](#settings-from-ci-inputs)):

```json
{
  "mode": "report",
  "guards": { "secret-scan": "block", "dead-links": "report" },
  "trusted_owners": ["your-org"],
  "ignore": ["vendor/**"]
}
```

- `report` writes findings and never fails the job. `block` fails it. Promote a guard once its run records show it was right.
- `trusted_owners` may use their actions by tag. Your own org is always trusted.
- A top-level `"mode": "report"` keeps every guard advisory, whatever the per-guard level says.
- `"enforce": ["<guard>"]` is the one exception: a guard listed there blocks even under `"mode": "report"`. The daily MCP promoter writes it once `mcp-server` has been clean for a week.
- A top-level `"mode": "block"` is the level of every guard the file does not list, except a check added since 2026-12-27, which reports until you name it ([ADR 0086](docs/adr/0086-a-new-check-reports-until-somebody-asks-for-more.md)). List a guard as `report` or `off` to opt it out.

### The level does not make GEL find more

`report` or `block` only decides what happens to a finding: `block` fails the job, `report` does not. It never changes what GEL looks for. A guard finds only the thing it checks, so a green GEL means "none of the guards found their thing", not "this pull request is correct".

What GEL does not find, even with every guard on `block`:

- Whether the change is right. It does not run your code, so a logic bug or a slowdown passes. `tests-with-change` only asks that a test file changed, not that a test covers the change.
- Whether another check is red or misconfigured. A failing SonarCloud check, or a Sonar project that does not exist, is not a GEL finding. `sonar-patterns` only scans the code for risky regex shapes.
- Whether a deploy really deployed. A workflow that skips because a secret is unset still ends green.
- Whether the numbers in `docs/brief.json` or the north-star file are true. GEL checks that they exist and are recent.

Treat `block` as "a known hygiene or safety rule is enforced", and keep your tests, build and other required checks for correctness.

Each run appends one JSON line to `gel-record.jsonl`: repo, commit, lane, each guard's result, its first 10 findings and the time. That record is how you decide to promote a guard.

## Lanes

GEL picks a risk lane from the changed files, never from a label: **A** docs and tests, **B** product code, **C** workflows, `docs/gel.json`, auth, payment, secrets, migrations, Dockerfiles and deploy config, where a person approves.

The lane also sets how much CI runs. `gel lane --base <sha>` prints the plan and writes it to the job outputs, and the shared Flisk CI (`flisk-sh/.github`) follows it:

| Lane | Package scripts | Python | CodeQL |
| --- | --- | --- | --- |
| A docs, tests, copy | lint, typecheck (and test when a test file changed) | pytest only when a test changed | skipped |
| B product code | lint, typecheck, test, build | pytest | yes |
| C sensitive paths | B plus test:integration, test:e2e, integration, e2e | pytest | yes |

A push to the default branch, the weekly run and a manual run have no diff to judge, so they always run lane C. `"minLane": "B"` (or `"C"`) in `docs/gel.json` sets a floor for a repo; a change can raise the lane, never lower it.

## How the guards are tested

Each guard has `guards/<name>/cases.json`, labelled good and bad. `node bin/gel.mjs selftest` must catch every bad case and pass every good one, or GEL's own CI fails. Every false alarm the bench found became a case first, then a fix.

## What GEL does not do

- It does not replace a code scanner, dependency review or a test suite. It checks the repo and PR facts those tools do not look at.
- It reads files and PR metadata. The guards themselves never run your code, and GEL cannot judge whether a change is correct in general. The opt-in `gel verify` and `gel perf` steps do run the build, the tests and the benchmark you name in `docs/gel.json`, and `change-verified` then asks the one question a machine can answer: do the tests notice this change. On Windows these commands use the POSIX shell from a standard Git for Windows installation.
- It never promotes a guard to `block` on its own. A person edits `docs/gel.json`, and that edit is lane C.
- The five-second and phone-input guards read a committed browser measurement, because layout cannot be read from source.

## Distribution (dry run)

`gel distribute --dry-run [--root .] [--json]` reads `docs/capabilities.json` and prints, for each surface (API, MCP, CLI, SDK, action, listing, website), what GEL would generate from it next to what the repo has by hand. It writes nothing, fetches nothing and publishes nothing. A capability with no `method` is assumed GET.

## Go further

[docs/loops.md](docs/loops.md) covers the parts that run around the guards: a scheduled north star measurement, per-guard precision and promote/demote advice, nightly fix PRs, the factory metrics, the [Cilytics](https://cilytics.flisk.si/) org view, and the release gate and deploy health workflows in [flisk-sh/.github](https://github.com/flisk-sh/.github).

[docs/mcp-connectors.md](docs/mcp-connectors.md) covers MCP connectors: how to tell a broken endpoint from one a directory has not scanned yet, what a Claude-directory listing can score on Tedix, and the server behavior that passes every scanner we tested.

## Status

Version v1.12.0, built and run by [flisk-sh](https://github.com/flisk-sh) on its own repos. It is not published to npm (`package.json` has `"private": true`); use it as an Action or from a clone. Releases: [GitHub releases](https://github.com/flisk-sh/gel/releases).

## License

MIT. See [LICENSE](LICENSE).
