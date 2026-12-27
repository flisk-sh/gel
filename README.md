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

It prints a table of the guards with findings and their level, one line that counts the rest (`58 passed, 23 do not apply`; `--all` lists them), then the first findings of each. A guard with nothing to look at, such as a Docker guard in a repository without a Dockerfile, does not apply and is never counted as a pass. Most guards are in `report` mode until you say otherwise. Seven block with no config: `secret-scan`, `conflict-markers`, `public-env-secrets`, `pinned-actions`, `workflow-permissions`, `legal-pages` and `shared-ci` (which only speaks in flisk-sh repos). Set one to `report` or `off` in `docs/gel.json` to opt out, or set `"mode": "report"` to keep everything advisory.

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

| Guard | Fails when |
| --- | --- |
| `conflict-markers` | a file still has git's merge conflict markers (`<<<<<<<`, `=======`, `>>>>>>>` in order at line starts), as `docs/loops.md` on GEL main did after #200. The `<<<<<<< SEARCH` / `>>>>>>> REPLACE` edit format and conflicts shown in a Markdown fence pass. Blocks by default; no baseline |
| `secret-scan` | an AWS, GitHub, Anthropic, OpenAI, Stripe live or Slack key, or a private key block, is in a file |
| `pinned-actions` | a workflow uses another org's action by tag or branch instead of a commit SHA |
| `workflow-permissions` | a job has no `permissions`, uses `write-all`, or checks out a fork's code under `pull_request_target` |
| `workflow-timeouts` | a workflow job that runs steps has no `timeout-minutes`, so a hang runs for GitHub's 360-minute default; `gel fix` adds 60 minutes |
| `frozen-install` | a workflow installs without a frozen form (`npm ci`, `--frozen-lockfile`), or `package.json` has no lockfile |
| `model-deprecation` | source code hardcodes an AI model id (`@cf/...`, `gpt-...`, `claude-...`, `gemini-...`) that a provider has retired or will retire within 30 days |
| `public-env-secrets` | a secret-named variable has a browser-bundled prefix (`VITE_`, `NEXT_PUBLIC_`, and others) |
| `dead-links` | a markdown or HTML link points to a file that is not in the repo |
| `done-without-green` | a PR says "all checks pass" while a check on its last commit is red |
| `migrations-append-only` | a PR edits, renames or deletes a migration already on the base branch |
| `api-contract` | a PR changes an OpenAPI spec so an existing client breaks |
| `tests-with-change` | a PR changes product code and no test file |
| `said-untested` | a pull request changes product code and its own description says that something was not tried (an open box, or a line that begins with it). A draft passes, and so does a line that names its follow-up, "tracked in #12" ([ADR 0049](docs/adr/0049-a-change-is-tried-for-real-before-it-ships.md)) |
| `browser-tests-run` | a repository has a Playwright suite and no workflow runs it on a pull request ([ADR 0049](docs/adr/0049-a-change-is-tried-for-real-before-it-ships.md)) |
| `repeat-fix` | a PR that fixes a file git already remembers as fixed twice or more adds no new test file (the third fix is where a bug becomes a repeat regression) |
| `stale-base` | a PR branch was cut before the base changed its CI or scoring files |
| `release-integrity` | a release has a non-SemVer tag, no CHANGELOG entry, a red check or assets without checksums |
| `repo-health` | the repo has no LICENSE, SECURITY.md, CONTRIBUTING.md or CODEOWNERS |
| `package-metadata` | a `package.json` lacks `license` (matching the LICENSE file's SPDX id), `engines`, `description` or `repository` (`private: true` skips repository/description); `gel fix` adds the license and repository |
| `dependabot-config` | an ecosystem in use is not covered by Dependabot or Renovate; `gel fix` writes the missing entries |
| `gitattributes-eol` | a `.gitattributes` line-ending rule has no `eol=lf` as its only eol setting (the Claude plugin directory refuses the repo) |
| `sonar-patterns` | a bash script tests with `[ ]` instead of `[[ ]]`, or a non-test `.ts` file has a backtracking-prone regex (the SonarCloud findings that keep coming back). Existing hits are frozen in `docs/gel.json` under `sonar_patterns.baseline` (file to count); a file may only get cleaner |
| `shared-ci` | in a flisk-sh repo, a deploy or release workflow that does not go through the org's shared CI. Blocks by default |
| `checks-green`, `deploy-delivered` | another check on the commit is red or says it is misconfigured (a SonarCloud project that does not exist), or a deploy workflow ends green and deployed nothing because a secret is unset |
| `change-verified`, `perf-budget` | opt-in: the project's own build or tests fail on the PR, no test notices the change (the tests still pass with it reverted), or a named benchmark is slower than its committed baseline. `gel verify` and `gel perf` run the commands |
| `docker-hardening` | a Dockerfile installs without `--ignore-scripts` or a frozen lockfile, runs an unpinned `npx`/`bunx`, copies `.` or a glob, or its final image runs as root (SonarCloud S6505, S8543, S6470, S6471). Reports by default; existing hits are frozen under `docker_hardening.baseline` |
| `workflow-global-install` | a workflow installs globally without `--ignore-scripts` or a fixed version, or runs `bun x` on an unpinned package (S6505, S8543). Reports by default; existing hits are frozen under `workflow_global_install.baseline` |
| `redundant-npm-install` | a release job installs its own npm for trusted publishing although the npm inside its Node (24.5.0 or newer) can do it, so alerts on what npm bundles wait there for an npm release; `gel fix` drops the step and its pin ([ADR 0043](docs/adr/0043-a-release-job-uses-the-npm-its-node-ships.md)) |
| `workflow-job-permissions` | a `write` scope is granted to the whole workflow instead of the job that needs it (S8233); `gel fix` moves it. Reports by default; existing hits are frozen under `workflow_job_permissions.baseline` |
| `bidi-chars` | a source file holds a bidirectional control character (S6389). Reports by default; existing hits are frozen under `bidi_chars.baseline` |
| `html-sanitization` | an escape skips the backslash, a regex filters script/style tags, strips tags in one pass, or checks a URL by substring (the CodeQL js/bad-tag-filter and incomplete-sanitization rules). Reports by default; existing hits are frozen under `html_sanitization.baseline` |
| `js-regex-backtracking` | the `sonar-patterns` regex shapes (SonarCloud S5852) in a non-test `.js`/`.mjs`/`.cjs` file, such as `.replace(/--.*$/gm, ...)`. Its own guard so a repo that blocks on `sonar-patterns` gets it as `report` first. Existing hits are frozen under `js_regex_backtracking.baseline` |
| `os-command-path` | a non-test JS/TS file that uses `child_process` starts a command by bare name, `execFileSync("bunx", ...)`, so PATH picks the binary (SonarCloud S4036). Give an absolute path or `process.execPath`. Reports by default; existing hits are frozen under `os_command_path.baseline` |
| `install-ignore-scripts`, `curl-https-only`, `log-injection`, `workflow-checkout-safety` | the SonarCloud security findings that keep coming back in CI config: an install without `--ignore-scripts` or an unpinned `npx` (S6505, S8543), `curl` without `--proto '=https'` (S6506), a log line carrying `error.message` or request data with its line breaks (S5145, heuristic), a `workflow_run` / `pull_request_target` checkout that keeps the token or takes the PR head (S7631). Each takes a frozen `baseline` in `docs/gel.json` |
| `shell-install-scripts`, `hardcoded-ip` | two more SonarCloud findings: a shell script that installs without `--ignore-scripts` (S6505), and an IP address written into the code (S1313) |
| `cleartext-url`, `insecure-random` | two more SonarCloud findings: an `http://` URL in code or a workflow (S5332), and `Math.random()` in source (S2245) |
| `docker-env-secret`, `public-tmp-dir`, `sri-integrity` | three more SonarCloud findings: a secret in a Dockerfile `ENV`/`ARG` (S6472), a fixed path in the shared temp directory (S5443), and a remote script or stylesheet with no `integrity` hash (S5725) |
| `third-party-hosts` | a served page loads a font, stylesheet or script from another company's host, which gets each visitor's address just to draw the page. Reports; `gel fix third-party-hosts` serves them from our own host |
| `docker-pip-binary` | a Dockerfile `RUN` calls `pip install` without `--only-binary :all:`, so a source package can run its setup script during the build (SonarCloud S8541) |
| `workflow-pipe-to-shell` | a workflow step pipes `curl` or `wget` into a shell or interpreter (`\| bash`, `bash <(curl ...)`), so a downloaded script runs unchecked with the job's secrets (SonarCloud S8482). Download, verify the checksum, then run it |
| `vite-client-types` | a Vite TypeScript app has no `vite/client` types, so `import.meta.env` fails to type-check (TS2339); the nightly autofix adds `src/vite-env.d.ts` |
| `file-url-path` | Node code uses `new URL(..., import.meta.url).pathname` as a file path, which breaks in a folder with a space and on Windows; the nightly autofix uses `fileURLToPath()` |
| `path-outside` | code asks `relative(...).startsWith("..")` to see if a path leaves a folder, which also refuses `..assets` inside it; `gel fix` looks for `..` and a separator |
| `stale-lockfile` | a `bun.lock` was written for other dependencies than its `package.json` asks for, so a frozen install stops; the nightly autofix lets Bun write it again |
| `security-txt-expiry` | the `Expires:` date of a `security.txt` is over or less than 180 days away; the nightly autofix proposes a new date and a person merges it |
| `unread-page` | code reads one page of a commit's GitHub check runs or workflow runs, so a failed one after the first 100 is not seen |
| `llm-surface` | a repo that calls an LLM has no inventory of its prompts, outside-text inputs and answer sinks (`docs/llm-surface.json`), or has a pre-prompt with no safety block or refusal path, outside text with no fence, or a model answer that reaches `run`, `write`, `share`, `fetch` or `exec` with no confirm step, or the user with no scrub; or a pull request changed one of them without updating the inventory ([details](docs/guards.md)) |
| `grasp` | a newcomer cannot read a text once and repeat it: the first sentence of the `package.json` description or README (plus any text you list in `docs/gel.json`) is over 25 words, uses a filler word (`seamless`, `robust`, `powerful`, `leverage`), a description is over 240 characters, or a text is empty. The 0-100 score is reported only |
| `worker-site-hygiene` | a static page loads more than 2 Google font families, has no `apple-touch-icon`, or is over its byte budget; or the committed `docs/bench/site-hygiene.json` is stale or reports a missing Permissions-Policy, HTTPS redirect, `robots.txt` Cache-Control, `security.txt`, `llms.txt` or an oversized 404 ([details](docs/guards.md)) |
| `adr-required`, `status-declared`, `north-star`, `product-brief` | opt-in: you declare a rule or a number in `docs/gel.json`, and GEL checks it |
| `cta-label` | the first button under a landing page's headline is a bare "Sign in" or "Learn more" (or over 6 words) instead of saying what the visitor gets and that it is free |
| `next-cta` | a landing page does not mark its one most likely next action: no element, or more than one, has `data-next-cta`, it lacks the `next-cta` class, it is not the first link, button or input under the `<h1>`, or the page has no spinning-border CSS with a reduced-motion fallback ([recipe](docs/next-cta.css)) |
| `five-second-test`, `input-in-viewport`, `agent-readiness`, `agent-surface`, `ice-score`, `click-map` | a landing page, a phone input, agent-discovery files, the OpenAPI/JSON-LD/llms.txt/trust pages agents read, an ICE table or a measured click map does not hold up |
| `endowment` | opt-in (`docs/gel.json` has `endowment`): a logged-out visitor of the landing page gets nothing of their own, or it is gone when they come back. A weekly visit types into the page and returns; no analytics ([docs/endowment](docs/endowment/README.md)) |
| `html-a11y-basics` | an HTML page has no `<main>` landmark (or `role="main"`), or no early skip-to-content link in `<body>` (to `#main`, `#content` or another id on the page). A Jekyll page is read with its includes and layout |
| `queue-merge-group-parity`, `queue-cost-budget`, `queue-main-duplicates`, `queue-required-satisfiable` | a merge queue would stall: a required check with no `merge_group` trigger, a shared concurrency group, a matrix over budget, a duplicate run on main, a ruleset rule nothing can satisfy. `gel queue-ready` scores all twelve items: [docs/queue.md](docs/queue.md) |
| `crawl-trap` | a Worker's robots.txt lets crawlers into pages it builds from another site's API, so a crawler can spend the free daily request limit |
| `crawl-loop` | a Worker's page links to its own search with words taken from the page, so a crawler that ignores robots.txt walks from result to result without end; the fixer makes the link a form button |
| `shared-files` | a file shared between repos was pasted or edited by hand, or is behind its source in GEL (`gel fix shared-files` brings it over) |
| `worker-request-budget`, `wrangler-observability` | a Cloudflare Worker is eating the free daily request budget, or a Worker's wrangler config (`wrangler.toml`, `wrangler.json`, `wrangler.jsonc`) has neither `observability.enabled` nor `observability.logs.enabled` on, so logs are lost; `gel fix` turns them on |
| `mcp-server` | an MCP server that directories and clients cannot verify: a tool with no title, no annotations or a description under 20 characters, a list advertised in `capabilities` that nothing answers, no `server/discover` or no `initialize`, or a live probe (`gel mcp-probe --url https://host/mcp --write docs/bench/mcp-probe.json`) that is missing, stale or shows a failing step or a WAF. The nightly loop fixes it and merges the fix, and reverts it if the live server gets worse ([docs/mcp-connectors.md](docs/mcp-connectors.md)) |
| `debug-statements` | `debugger`, `var_dump`, `print_r`, `binding.pry` or `pdb.set_trace()` is left in non-test code, or `console.log` / `console.debug` in browser-facing source (`public/`, `site/`, `.jsx`, `.tsx`, `.vue`, `.svelte`, `.astro`; `src/` can be a server or CLI, so it is not assumed). Build scripts, `bin/` and `scripts/` may print. Add `gel-ignore` to a line to keep it |
| `env-example-parity` | code reads an environment variable (`process.env.X`, `import.meta.env.X`, `os.environ["X"]`, `ENV["X"]`, `getenv("X")`) that the repo's `.env.example` (or `.sample`, `.template`) does not list. Skipped when there is no example file |
| `directory-policy` | a Claude plugin (a folder with `.claude-plugin/plugin.json`) would be refused or held by the plugin directory (claude.ai/directory): text in skills, commands, agents or the README with a code block, an install or shell command, a package manager name, a settings or credentials file name, a `$VARIABLE`, a web address, a bare domain or file name like `robots.txt`, a hook name, an agent file name, a Claude Code option, another agent started, an HTML character code or a link that is not plain `[text](target)` (only the changed files on a pull request); anything that sends data elsewhere, sends the user's key to a second domain, fetches instructions, runs a little-known package, installs another plugin or changes the machine for good; or an unknown `plugin.json` field. The nightly loop and `gel-fix` reword the safe cases ([details](docs/guards.md)) |
| `privacy-page` | a Cloudflare Worker repo (`wrangler.toml` at the root, no static site) serves pages from code and has no privacy page: no `PRIVACY.md`, no `docs/privacy.md`, no `/privacy` route; or a `PRIVACY.md` GEL wrote is stale because the code's tables, cookies or hosts changed. The nightly loop writes it from facts in the code ([details](docs/guards.md)) |
| `shared-legal-pages` | a Flisk site keeps or links its own privacy, terms, about or contact page instead of the shared ones on flisk.si (ADR 0023). Reports |
| `site-chrome` | a page of a Flisk site has no shared Flisk bar (the header), ADR 0030. Blocks; the `site-chrome` batch producer adds it, and a footer where the page has none. A page that must stay bare says `gel:no-site-chrome <reason>` |
| `seo-meta`, `site-files`, `legal-pages` | a static site (an `index.html` in `public/`, `site/` or the root) has a page without a title, description, `lang`, viewport, canonical link, Open Graph (`og:title`, `og:description`, `og:image`) or `twitter:card`; lacks `robots.txt`, a sitemap, `llms.txt`, a favicon or a 404 page; or has no privacy policy page, terms of service page or contact address (a `mailto:` link or a contact page). A Jekyll `index.html` is read with its includes and layout. Ported from [Preflight](https://preflight.sh)'s launch checks, offline |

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
