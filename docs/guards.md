# Guards

Every guard GEL runs, with the exact rule it fails on. The short list is in the [README](../README.md#what-it-catches).

Wherever this page says `docs/gel.json`, the `config` input of the action or the reusable workflow sets the same keys, and `mode`, `block`, `report` and `off` set levels: see [Settings from CI inputs](../README.md#settings-from-ci-inputs).

How `gel run` treats findings, borrowed from the top three rows of [agent-ice.md](agent-ice.md): a finding repeated on the same file, line and message is reported once (Uber uReview); when one guard gives the same message for more than three places, the report and the annotations show three and one line naming the rest (HubSpot Sidekick); and a guard that crashes fails closed with the error as its finding, instead of passing or stopping the whole run (PostHog StampHog).

<!-- gel:guards -->
## Secrets

A key that leaked, or is about to. Core.

| Check | Fails when | For | |
| --- | --- | --- | --- |
| `secret-scan` | an AWS, GitHub, Anthropic, OpenAI, Stripe live or Slack key, or a private key block, is in a file (test files, sample TLS keys and doc placeholders are skipped) | any | blocks by default |
| `public-env-secrets` | a variable that a bundler copies into the browser (`VITE_`, `NEXT_PUBLIC_`, `REACT_APP_`, `NUXT_PUBLIC_`, `EXPO_PUBLIC_`, `PUBLIC_`) is named like a secret: `SECRET`, `PRIVATE`, `PASSWORD`, `SERVICE_ROLE`, or an OpenAI, Anthropic, Stripe, Resend, AWS, GitHub and similar `KEY` or `TOKEN`. A git-ignored `.env` does not help: the value is in the JavaScript every visitor downloads. Publishable, anon, site and client-id names, `_URL` and `_LENGTH` settings, test files and markdown are skipped. Fix: call the vendor from a server or edge function, keep the key in a server-only variable, and rotate any key that was ever deployed | any | blocks by default |

## Honest pull requests

What a pull request says against what the checks say. Core.

| Check | Fails when | For | |
| --- | --- | --- | --- |
| `done-without-green` | a pull request says "all checks pass" or "ready to merge" while a check on its last commit is red | pull-request |  |
| `said-untested` | a pull request changes product code and its own description says that something was not tried (an open box, or a line that begins with it). A draft passes, and so does a line that names its follow-up, "tracked in #12" ([ADR 0049](adr/0049-a-change-is-tried-for-real-before-it-ships.md)) | pull-request |  |
| `stale-base` | a pull request branch was cut before the base branch changed its CI or scoring files (`.github/workflows/**`, `.github/actions/**`, `scripts/scores/**`, `Makefile`, `docs/gel.json`; tune with `stale_base.watch` and `stale_base.ignore`). Its checks then run old gates and can fail on something the base already fixed. It reads changed paths only, and a push scan passes. Fix: merge or rebase the base branch. | pull-request |  |
| `checks-green` | another check on the pull request's last commit is red (`failure`, `timed_out`, `cancelled`, `action_required`, a failed commit status), a check says it is misconfigured even though it ended green or neutral (SonarCloud "Project doesn't exist", bad credentials, an expired token), `gel-ctx` waits up to `GEL_WAIT_SECONDS` (default 360, inside the job's 10 minute limit) for the other checks to finish, because GEL starts at the same time as they do. It stops waiting when a job of GitHub Actions has been queued for a minute: no runner is free, and GEL holds one (ADR 0033; not with `allow_pending: false`). A check still running after that only warns: busy runners made GEL fail on checks that later went green, and the running check reports its own result. `"allow_pending": false` makes a still-running check block again. Unlike `done-without-green` it does not need the PR text to claim anything. Tune with `checks_green`: `ignore` (check names), `allow_pending` | pull-request |  |

## Workflow safety

The files that run with your token. Core.

| Check | Fails when | For | |
| --- | --- | --- | --- |
| `pinned-actions` | a workflow uses another org's action by tag or branch instead of a commit SHA | workflows | `gel fix pinned-actions` |
| `workflow-permissions` | a workflow job has no `permissions` (and no top-level one), uses `write-all`, or checks out the fork's code under `pull_request_target` | workflows | blocks by default |
| `workflow-timeouts` | a workflow job that runs steps has no `timeout-minutes`, so a hang runs for GitHub's 360-minute default. A job that only calls a reusable workflow (`uses:`) is skipped: the timeout lives in the callee | workflows | `gel fix workflow-timeouts` |
| `curl-https-only` | mirrors SonarCloud **S6506**. A `curl` in a workflow, a shell script or a Dockerfile has no `--proto '=https'` (a flag on a `\` continuation line counts). Only a curl that runs counts, not a package name (`apt-get install curl`), `which curl` or an echo message. Skipped: comments, heredoc bodies, `curl --version`, and a curl whose every target is localhost, `*.localhost`, 127.0.0.1, `[::1]` or 0.0.0.0, with or without `http://`. A variable target counts as local only with `--resolve ...:127.0.0.1` or a `Host:` header that names a local host. Freeze existing hits as `"curl_https_only": {"baseline": {"scripts/x.sh": 1}}` | workflows, shell, docker | `gel fix curl-https-only` |
| `workflow-checkout-safety` | mirrors SonarCloud **S7631**. A workflow triggered by `workflow_run` or `pull_request_target` has an `actions/checkout` step with no `persist-credentials: false`, or with a `ref:` of the PR head (`github.event.pull_request.head.*`, `github.head_ref`, `github.event.workflow_run.head_*`, `refs/pull/...`). Other triggers are not checked. Freeze existing hits as `"workflow_checkout_safety": {"baseline": {".github/workflows/x.yml": 1}}` | workflows | `gel fix workflow-checkout-safety` |
| `workflow-job-permissions` | a `write` scope is granted to the whole workflow instead of the job that needs it (S8233); `gel fix` moves it. Reports by default; existing hits are frozen under `workflow_job_permissions.baseline` | workflows | `gel fix workflow-job-permissions` |
| `workflow-pipe-to-shell` | mirrors SonarCloud **githubactions:S8482**. A workflow or composite-action line pipes `curl`/`wget` into `sh`, `bash`, `zsh`, `dash`, `node`, `python`, `perl`, `ruby`, `bun` or `deno` (also behind `sudo`), or runs `bash <(curl ...)` / `sh -c "$(curl ...)"`. `\` continuations are joined; comments and NOSONAR lines are skipped. Fix: download to a file, check its checksum or signature, then run it. Reports by default | workflows | `gel fix workflow-pipe-to-shell` |

## Installs

What you pull in, and what it may run. Core.

| Check | Fails when | For | |
| --- | --- | --- | --- |
| `frozen-install` | a workflow installs with `npm install`, `bun install`, `yarn install`, `pnpm install` or `pip install` and no frozen form (`npm ci`, `--frozen-lockfile`, `--immutable`, `--require-hashes`; packages named by exact version pass when the install runs none of their code, with `--ignore-scripts` or `--only-binary :all:`, [ADR 0083](adr/0083-an-exact-version-that-runs-no-code-may-be-installed-by-name.md)), or a `package.json` with dependencies has no lockfile beside it, nor beside the workspace root that lists it as a member. Global installs (`-g`) are skipped | workflows, package | `gel fix frozen-install` |
| `stale-lockfile` | a `bun.lock` lists other dependencies or ranges than the `package.json` files it covers: a range that moved, a package added or removed, a workspace it does not know. `bun install --frozen-lockfile` then stops, or installs an older version than package.json asks for. A folder with a lockfile of its own inside a workspace is judged against that lockfile and the root's. On a pull request a changed package.json is enough to look at its lockfile. Only `bun.lock` is read, not npm, pnpm or yarn; `overrides` and `catalog` values are not compared. The nightly autofix runs `bun install --lockfile-only`. From flisk-sh/flisk-saas-starter#54, where Dependabot raised package.json alone | package | `gel fix stale-lockfile` |
| `install-ignore-scripts` | mirrors SonarCloud **S6505** and **S8543**. A workflow or composite-action line runs `bun install\|add`, `npm ci\|install\|add`, `pnpm install\|add` or `yarn install\|add` without `--ignore-scripts` (each command of a line on its own, so `bun install --ignore-scripts \|\| bun install` fails on the fallback), runs `npx --yes` without `--ignore-scripts`, or runs `npx` / `bunx` on a package with no `@version` and no `--no-install`. Global installs (`-g`) and comments are skipped. Fix: `bun install --frozen-lockfile --ignore-scripts`, `npx --no-install tsc` or `npx wrangler@3.50.0`. Freeze existing hits as `"install_ignore_scripts": {"baseline": {".github/workflows/ci.yml": 3}}` | workflows | `gel fix install-ignore-scripts` |
| `workflow-global-install` | a workflow installs globally without `--ignore-scripts` or a fixed version, or runs `bun x` on an unpinned package (S6505, S8543). Reports by default; existing hits are frozen under `workflow_global_install.baseline` | workflows | `gel fix workflow-global-install` |
| `redundant-npm-install` | a release job installs its own npm for trusted publishing although the npm inside its Node (24.5.0 or newer) can do it, so alerts on what npm bundles wait there for an npm release; `gel fix` drops the step and its pin ([ADR 0043](adr/0043-a-release-job-uses-the-npm-its-node-ships.md)) | release | `gel fix redundant-npm-install` |
| `shell-install-scripts` | mirrors SonarCloud **shell:S6505**. A `.sh` / `.bash` command installs packages (`bun`, `npm`, `pnpm`, `yarn`) without `--ignore-scripts`. Global installs, comments, heredocs and `echo` text are skipped. Fix: add the flag, or `# NOSONAR` with the reason when a script is needed. Reports by default | shell | `gel fix shell-install-scripts` |

## Leftovers

What should have been taken out before the commit. Core.

| Check | Fails when | For | |
| --- | --- | --- | --- |
| `conflict-markers` | a file still has git's merge conflict markers (`<<<<<<<`, `=======`, `>>>>>>>` in order at line starts), as `docs/loops.md` on GEL main did after #200. The `<<<<<<< SEARCH` / `>>>>>>> REPLACE` edit format and conflicts shown in a Markdown fence pass. Blocks by default; no baseline | any | blocks by default |
| `bidi-chars` | a source file holds a bidirectional control character (S6389). Reports by default; existing hits are frozen under `bidi_chars.baseline` | any |  |
| `debug-statements` | debug output left in code a user runs. Anywhere outside tests, `scripts/`, `bin/` and build or config files: `debugger`, PHP `var_dump`, `print_r`, `dd`, `dump`, Ruby `binding.pry`, `byebug`, Python `pdb.set_trace()`, `breakpoint()`. `console.log` and `console.debug` only in browser-facing source (`public/`, `site/`, or a `.jsx`, `.tsx`, `.vue`, `.svelte`, `.astro` file); `src/` is not assumed to be browser code, because a CLI or server prints on purpose. Comment lines and lines containing `gel-ignore` are skipped. Reads changed files on a pull request | any |  |

## Tests

Whether a change was tried, and how risky it is. Core.

| Check | Fails when | For | |
| --- | --- | --- | --- |
| `tests-with-change` | a pull request changes product code and no test file in the same pull request. It reads changed paths, never the PR title. Docs, generated files, config, fixtures and test-only changes pass. Tune with `tests_with_change` (`source`, `tests`, `exempt` globs). GEL's own `gel/batch` pull requests pass, except one that changes what a visitor gets (ADR 0037). An exact copy of a file from another flisk-sh repository passes when a workflow runs its `sync-<name>.mjs --check` (ADR 0046) | pull-request |  |
| `browser-tests-run` | a repository has a Playwright suite and no workflow runs it on a pull request ([ADR 0049](adr/0049-a-change-is-tried-for-real-before-it-ships.md)) | js |  |
| `change-verified` | opt-in (`verify` in `docs/gel.json`): `gel verify` ran the project's own `install`, `build` and `test` on the pull request and one exited non-zero or timed out; or product code changed and `gel verify` never ran; or a changed source file, put back to its base version, still passes the tests (no test exercises the change; the check runs the tests once per changed file, at most `max_revert_files`, default 5, and skips a file with uncommitted edits). Config: `"verify": {"install": "bun install --frozen-lockfile", "build": "bun run build", "test": "node --test scripts/*.test.mjs", "source": ["src/**"], "revert_check": true, "timeout_s": 600}`. The commands run on the PR's own checkout: use the workflow under `pull_request`, never `pull_request_target` | pull-request | opt-in |
| `perf-budget` | opt-in (`perf_budget.command` in `docs/gel.json`): a named benchmark, run by `gel perf` (median of `runs`, default 3; the command prints a number or `{"value": n, "unit": "s"}` on its last line), is worse than the baseline in `perf_budget.baseline` (default `docs/bench/perf-baseline.json`) by more than `tolerance` (default 0.1) in the `better` direction (`lower` default); or the command crashes or prints no number; or the baseline file is missing; or code changed and the benchmark never ran. `gel perf --update-baseline` writes the baseline. Measure the baseline on the CI runner, not a laptop: runners differ | pull-request | opt-in |
| `risk-history` | opt-in on pull requests: a changed product file has a past that predicts trouble. Each file is scored 0 to 100 from its own git history (needs full history; a shallow clone, a push scan or a repo under `min_commits` does not apply and passes): fix and revert commits per change (up to 60), changed in the last 14 days (15), how often it changes (15), and no test in this pull request (10). It fails when a file scores `threshold` (default 60) or more, and the finding lists each part, so the number can be checked. A fix pull request (a subject starting `fix` or `hotfix`) that touches a test passes whatever the past scores; `repeat-fix` still asks a repeat fix for a new test file. Any other pull request that adds or changes a test gets the finding as a warning, which never blocks, even where the guard is on `block`. The history stops at the base commit, so a pull request's own commits do not count. Subjects starting `fix` or `hotfix` count as fixes and `Revert` as reverts. Tune with `risk_history` (`threshold`, `min_commits`, `weights`, `exempt`). It reads git, not the author, so a first-time contributor is not penalised | pull-request |  |
| `repeat-fix` | a pull request is a fix (a commit subject starts with `fix` or `hotfix`) and touches a product file that git history shows already took `min_fixes` (default 2) or more fix commits, and the pull request adds no new test file. Editing an existing test does not count: the new test is the one that fails without the fix. A push scan, a shallow clone and a pull request with no fix subject pass. Tune with `repeat_fix` (`min_fixes`, `tests`, `exempt`) | pull-request |  |

## Migrations

Changes to a database that already ran. Core.

| Check | Fails when | For | |
| --- | --- | --- | --- |
| `migrations-append-only` | a pull request edits, renames or deletes a migration that is already on the base branch (Rails, Django, Alembic, Prisma, Knex, Drizzle, Supabase, Flyway, golang-migrate and others). Adding a migration is fine | database, pull-request |  |

## API

How an API looks, and changes that break a client. Core.

| Check | Fails when | For | |
| --- | --- | --- | --- |
| `api-contract` | a pull request changes an OpenAPI or Swagger spec (JSON or YAML) so that an existing client breaks: an endpoint or method removed, a new required parameter or request body, a path parameter or a 2xx response gone | api, pull-request |  |
| `api-spec` | code routes `/v1/` or `/api/` (a router call, a route table or a comparison with the request path, not a path string alone) and no OpenAPI file, `llms.txt` or source file describes it; an `openapi.json` is not valid JSON; or an operation in the file has no `operationId`, no description or summary, or no responses. A house can name the version a new file has (`"api": {"openapi": "3.1"}`). A description made in code is read live, with `gel api <address>` | api |  |
| `api-version` | a pull request adds an OpenAPI file, or a new version in one, and its paths have no `/v1` or the like, in the path or in the address of the server. A version in a parameter or header counts. Addresses that were there are left alone, and so are `/health`, `/openapi.json` and the like | api, pull-request |  |
| `api-key` | an OpenAPI file has a security scheme `apiKey` in the query, or a query or path parameter that can only be a secret (`api_key`, `access_token`, `client_secret`, `password`; `key` and `token` alone are left alone). A house can ask for `Authorization: Bearer` in a new API (`"api": {"key": "bearer"}`) | api |  |
| `api-errors` | an error answer in an OpenAPI file has no field in common with the shape most errors have; a `429` names no `Retry-After` header; or, with no file to read, the code of an API has no `code` in its errors and no problem document (RFC 9457). A house can name the fields for a new API (`"api": {"error": ["error.code", "error.message"]}`) | api |  |
| `api-shape` | a pull request adds an API to an OpenAPI file with both `camelCase` and `snake_case` names, or with a call that answers with a list that is not in an object, so nothing can be added next to it. A house can choose the style (`"api": {"names": "camelCase", "time": "date-time", "list": ["items", "next"]}`); `"any"` leaves one free | api, pull-request |  |
| `api-sunset` | an operation in an OpenAPI file is `deprecated` and names no date in its description, no `x-` field with one and no `Sunset` header (RFC 8594). A house can ask for the headers (`"api": {"sunset": ["Deprecation", "Sunset"]}`) | api |  |
| `api-routes` | a repository routes an API and has an OpenAPI file or makes one in code, and no test reads its `paths`, no library makes it from the routes, and no tool such as Schemathesis or Dredd runs against it | api |  |

## Decisions

A sensitive path changed with no record of why. Core.

| Check | Fails when | For | |
| --- | --- | --- | --- |
| `adr-required` | opt-in: a pull request touches a path listed in `adr_required.paths` and adds no ADR (a new `.md` under `adr_required.directory`, default `docs/adr`) with Context, Decision, Alternatives and Consequences sections. `min_lane` sets the lowest risk lane that triggers it. No `paths`, no rule | pull-request | opt-in |

## Repo basics

The things every repository should have. Core.

| Check | Fails when | For | |
| --- | --- | --- | --- |
| `dead-links` | a markdown or HTML link points to a file that is not in the repo. Links in code, in HTML comments and with a placeholder (`%BASE_URL%`) are skipped | any |  |
| `repo-health` | a repo has no LICENSE, SECURITY.md, CONTRIBUTING.md or CODEOWNERS (root, `.github/` or `docs/`), or its README has no sentence saying what it is for. List files the org supplies from its `.github` repo in `docs/gel.json` as `"repo_health": {"inherit": ["security", "contributing"]}` | any |  |
| `dependabot-config` | the repo uses an ecosystem (npm, pip, go, cargo, docker, github-actions and others) that `.github/dependabot.yml` (or a Renovate config) does not cover | any | `gel fix dependabot-config` |
| `package-metadata` | a `package.json` lacks required metadata: non-private packages must declare `license` (matching the LICENSE file's SPDX id), `engines`, `description`, and `repository`; `private: true` packages require `license` and `engines` | package | `gel fix package-metadata` |
| `env-example-parity` | an example env file (`.env.example`, `.env.sample`, `.env.template`, `.env.dist`, `example.env`) exists, and code reads a variable it does not list: `process.env.X`, `process.env["X"]`, `import.meta.env.X`, `os.environ["X"]`, `os.getenv("X")`, `ENV["X"]`, `env("X")`, `getenv("X")`. A commented-out entry (`# X=`) counts as listed. Runtime and CI variables (`NODE_ENV`, `CI`, `PORT`, `GITHUB_*`, `VERCEL*`) are skipped; add others under `env_example_parity.ignore` in `docs/gel.json`. A read with a fallback (`?? "x"`, `\|\| "x"`, or a second argument to `os.environ.get`, `os.getenv`, `env`, `getenv`) is optional and skipped; a fallback of `undefined`, `null` or `None` is not. Tests, scripts, docs and workflows are not scanned. Whole tree. Validated on 7 real example files in 5 repos: 8 findings, 3 real (the other 5 were reads with a fallback, now skipped) | any |  |
| `security-txt-expiry` | a `security.txt`, or JavaScript or TypeScript that builds one, has an `Expires:` date that is over or less than 180 days away. After that date a researcher should not trust the contact (RFC 9116). Tests and dates worked out at run time are left alone. `gel fix` writes the first day of a month less than a year ahead; a person merges it, because the date promises that the contact works. A signed file is left for a person. From reviews of flisk-sh/grow#163 and flisk-sh/learn#75 | site, worker | `gel fix security-txt-expiry` |
| `house-rules` | `docs/house.json` of the repository asks for a file that is not there, or for a text that must or must not be in some files; or the file itself is wrong. A pull request is judged by the rules on its base branch | own-house |  |

## Docker

Images that run too much, or hold a secret. Core.

| Check | Fails when | For | |
| --- | --- | --- | --- |
| `docker-hardening` | a Dockerfile installs without `--ignore-scripts`, runs `npx --yes` (which installs on demand and runs lifecycle scripts), runs an unpinned `npx`/`bunx`, copies `.` or a glob, or its final image runs as root (SonarCloud S6505, S8543, S6470, S6471). Reports by default; existing hits are frozen under `docker_hardening.baseline` | docker | `gel fix docker-hardening` |
| `docker-env-secret` | mirrors SonarCloud **S6472**. A Dockerfile `ENV` or `ARG` names a secret (PASSWORD, SECRET, TOKEN, API_KEY, PRIVATE_KEY, CREDENTIAL; names ending `_FILE`, `_PATH`, `_DIR`, `_URL`, `_NAME`, `_ID` are skipped). Fix: a BuildKit secret mount or a run-time variable. Reports by default | docker |  |
| `docker-pip-binary` | mirrors SonarCloud **docker:S8541**. A Dockerfile `RUN` line calls `pip install`, `pip3 install` or `python -m pip install` with no `--only-binary` option. Fix: `--only-binary :all:`. Reports by default | docker |  |

## Code safety

Lines that are easy to attack. Core.

| Check | Fails when | For | |
| --- | --- | --- | --- |
| `sonar-patterns` | a file whose first line is a bash shebang tests with `[ ... ]` instead of `[[ ... ]]` (comments, heredoc bodies and `#!/bin/sh` files are skipped), or a non-test `.ts` file has a backtracking-prone regex (one finding per line): `.replace`/`.match`/`.split` with `/x.*$/m` on every line, trailing `\s*$`, `.replace(/x+$/, ...)`, `.replace(/^x+/, ...)`, `.replace(/^x+\|x+$/g, ...)`, a `split`/`replace` regex padded with `\s*`, or lazy `(.+?)\s*$`. Freeze existing hits in `docs/gel.json` as `"sonar_patterns": {"baseline": {"scripts/x.sh": 2}}`: a file with at most its baseline count passes, any other file must be clean. Lower the numbers as files are fixed | js, shell | `gel fix sonar-patterns` |
| `log-injection` | mirrors SonarCloud **S5145**. A line heuristic, not data flow, so keep it in `report` mode: a non-test `.ts`/`.js`/`.mjs`/`.cjs` log call (`console.*`, `log()`, `logger.*`, `core.info\|warning\|error`) that carries `error.message`, `req.body\|query\|params\|headers`, `searchParams`, `process.argv` or `github.event`; or an `::error::` / `::warning::` / `::notice::` line in a workflow or `.sh` file that interpolates `${{ github.event.* }}`, `github.head_ref`, `inputs.*`, `steps.*.outputs.*` or a `$MESSAGE`-style variable. A line that strips line breaks (`.replace(/[\r\n]/g, ...)`, `sanitize`, `JSON.stringify(`, `tr -d '\r\n'`) passes. Freeze existing hits as `"log_injection": {"baseline": {"src/a.ts": 2}}` | js, workflows, shell |  |
| `os-command-path` | mirrors SonarCloud **S4036**. A non-test `.ts`/`.js`/`.mjs`/`.cjs` file that imports `child_process` and calls `exec`, `execSync`, `execFile`, `execFileSync`, `spawn` or `spawnSync` with a string literal command that has no slash (for `exec`/`execSync`, the first word of the command line). `process.execPath`, a variable, `/usr/bin/git` or `./run.sh` passes; a RegExp `.exec(` is not a process. `process.execPath, ["x", ...]` (bun's `bun x`) in a file with a node shebang is flagged too. A call split over lines, `execFileSync(\n  "docker",`, counts, reported on the command's line. `gel fix` swaps a bare `bunx`/`bun`/`node` for `process.execPath` (and gives a node-shebang file a bun shebang) only when every way the repo starts the file (package.json scripts, workflows, shell scripts, the shebang, importers) uses that runtime. Text heuristic, so `report` by default. Freeze existing hits as `"os_command_path": {"baseline": {"scripts/x.mjs": 2}}` | js |  |
| `js-regex-backtracking` | mirrors SonarCloud **javascript:S5852**: the `sonar-patterns` regex shapes in a non-test `.js`/`.mjs`/`.cjs` file (built output under `dist/`, `build/`, `node_modules/` and `*.min.js` skipped). A separate guard so a repo that blocks on `sonar-patterns` is not made stricter by a pin bump. Freeze existing hits as `"js_regex_backtracking": {"baseline": {"scripts/x.mjs": 1}}` | js |  |
| `html-sanitization` | a regex filters script/style tags, strips tags in one pass, or checks a URL by substring (the CodeQL js/bad-tag-filter and incomplete-sanitization rules). Reports by default; existing hits are frozen under `html_sanitization.baseline` | js | `gel fix html-sanitization` |
| `hardcoded-ip` | mirrors SonarCloud **S1313**. A quoted string in a non-test source file is an IPv4 address or a URL with one as its host; loopback, `0.0.0.0`, broadcast and documentation ranges pass. Reports by default | any |  |
| `cleartext-url` | mirrors SonarCloud **S5332** (javascript, githubactions). A quoted `http://`, `ftp://`, `telnet://`, `amqp://` or `smtp://` URL in a non-test JS/TS file, or an `http://` URL on a non-comment line of a workflow. Loopback (including `a.b.localhost`), `example.*`, XML namespaces and hosts filled in at run time (`${host}`, `$HOST`) pass; a literal `{name}` placeholder counts, as in SonarCloud. Fix: use `https://`, or `# NOSONAR` with the reason. Reports by default | js, workflows |  |
| `insecure-random` | mirrors SonarCloud **S2245**. A non-test JS/TS file calls `Math.random()`. Fix: `crypto.getRandomValues()` or `crypto.randomUUID()`, or `// NOSONAR` for non-secret use. Reports by default | js |  |
| `public-tmp-dir` | mirrors SonarCloud **S5443**. A non-test JS/TS or Python file names `/tmp`, `/var/tmp` or `/dev/shm`, or calls `os.tmpdir()` / `tempfile.gettempdir()`. Fix: `fs.mkdtemp` or `tempfile.mkdtemp`. Reports by default | any |  |

## Code traps

Lines that work here and break elsewhere. Core.

| Check | Fails when | For | |
| --- | --- | --- | --- |
| `vite-client-types` | a package.json lists `vite`, its folder holds TypeScript (a tsconfig or a `.ts`/`.tsx` file), and no `.d.ts` or tsconfig there names `vite/client`, so `import.meta.env` fails to type-check (TS2339). A generated tsconfig with its own `types` (Flisk writes `["node"]`) hides Vite's types. Fix: `src/vite-env.d.ts` with `/// <reference types="vite/client" />`; the nightly autofix writes it. Reports by default | package | `gel fix vite-client-types` |
| `file-url-path` | a JavaScript or TypeScript file that imports a Node module uses `new URL(..., import.meta.url).pathname`. That is the path of a web address: a space is `%20` and a Windows path starts with `/C:/`, so the file is not found there. Browser code (no Node import), strings, comments and a `decodeURIComponent(...)` around it are left alone. A URL kept in a variable first is not seen. `gel fix` writes `fileURLToPath(new URL(...))` and its import; a `.pathname` with more code after it (`.replace(...)`), an address from a variable and a line that works with other URLs are left for a person. Mark a line `// NOSONAR` to keep it. From a review of flisk-sh/founder#125 | js | `gel fix file-url-path` |
| `path-outside` | a `const` that holds the result of `relative()` from a path module is asked `.startsWith("..")`. That refuses a file inside the folder whose name begins with two dots (`..assets`). Strings, comments and values from anywhere else are left alone; `relative(...).startsWith("..")` in one expression, `let` and `require` are not seen. `gel fix` writes `rel === ".." \|\| rel.startsWith(".." + sep)` and imports `sep`; a person merges it. Mark a line `// NOSONAR` to keep it. From a review of flisk-sh/flisk-cli#856 | js | `gel fix path-outside` |
| `unread-page` | JavaScript or TypeScript asks GitHub for 100 (the most a page holds) check runs, check suites or workflow runs of a commit, and nothing nearby asks for page two (`page=`, `--paginate`) or compares `total_count`. A failed check after the first 100 is then not seen: gel's own commits have up to 239. Test files, one check by name (`check_name=`) and lists that are not about one commit are left alone. No fixer: how to read the next page depends on the caller, so a person writes it (`lib/check-runs.mjs` is an example). Mark a line `// NOSONAR` when the count is checked elsewhere. From a review of flisk-sh/gel#679 | js |  |

## Release

A release or deploy that says more than it did. Core.

| Check | Fails when | For | |
| --- | --- | --- | --- |
| `release-integrity` | a release whose tag is not SemVer, whose commit is gone or off the default branch, with no CHANGELOG entry, a red or missing check, an earlier failed release run, or assets without checksums (or an SBOM, if required). Feed it `gel release-ctx --repo o/n --tag v1.2.3 > ctx.json`, then `gel run --ctx ctx.json`; it complements the org `release-gate` rather than replacing it | release |  |
| `deploy-delivered` | a deploy workflow (named or built like one: `wrangler`, `deploy-pages`, `npm publish`, `flyctl deploy` and others) gates its steps on a secret-backed variable being set (`if: env.X != ''`) and no step fails when it is empty, so an unset `CLOUDFLARE_API_TOKEN` gives a green run that deployed nothing; or the latest deploy run on the default branch (`ctx.deployRuns`, read by `gel-ctx`) ended `success` with every deploy step `skipped`. Fix by failing the job when the secret is empty (`exit 1`). If the skip is on purpose, list the file in `deploy_delivered.allow_skip` | release |  |

## Merge queue

Queues that cost too much or never merge. Core.

| Check | Fails when | For | |
| --- | --- | --- | --- |
| `queue-merge-group-parity` | a repo that runs a merge queue has a workflow that behaves differently on `merge_group`: a required check (from `queue.requiredChecks`) whose workflow has no `merge_group` trigger; a concurrency group with no `github.ref`, `github.sha` or `github.run_id` (a constant, or `github.head_ref`, which is empty on `merge_group`); a job with no `timeout-minutes`, or a `needs` chain longer than the queue's check timeout (default 60); a diff base read from `github.base_ref` or `github.event.pull_request.base.*`; bash-only syntax in a `run` step with no `shell` on a Windows job (or `mapfile`, `readarray`, `declare -A` on a macOS job). Applies when a workflow has `merge_group` or `docs/gel.json` has `queue`. Whole tree. See [Before you turn on a merge queue](queue.md) | merge-queue |  |
| `queue-cost-budget` | a `merge_group` workflow of 10 or more legs (`queue.reuse_from_legs`) or with a matrix built at run time neither reuses the pull request's passing run nor path-filters its legs, or a matrix on `merge_group` is over `queue.max_matrix_legs` (20). A run-time matrix declares its size under `queue.legs`; `queue.queue_full` holds a written reason per workflow. Whole tree | merge-queue |  |
| `queue-main-duplicates` | a workflow runs on `merge_group` and also on `push` to the default branch (`main`, `master`, `queue.default_branch`), so the commit the queue just tested is tested again. `queue.main_duplicates` holds a written reason per workflow. Whole tree | merge-queue |  |
| `queue-required-satisfiable` | online (needs `ctx.queue`, from `gel queue-ready --repo o/n` or `--snapshot`): an active ruleset rule can never be satisfied, such as a required check or code scanning tool that never reported on a `merge_group` or default-branch commit, or a `code_coverage` or `code_quality` rule with no uploader. Without a snapshot it passes | merge-queue |  |

## Site

What a page needs to be found, read and trusted. Core.

| Check | Fails when | For | |
| --- | --- | --- | --- |
| `worker-site-hygiene` | checks static pages (`index.html`, `public/`, `docs/`, `site/`) for Google font families (`worker_site_hygiene.max_fonts`), a missing `apple-touch-icon`, and a byte budget (`max_bytes`); and, when `docs/bench/site-hygiene.json` exists or `worker_site_hygiene.result` is set, validates the measurement: age (`max_age_days`, default 30), Permissions-Policy, HTTPS redirect, `robots.txt` Cache-Control, `/.well-known/security.txt`, `/llms.txt` and 404 size (`max_404_bytes`) | site |  |
| `html-a11y-basics` | an HTML file in the five-second-test page list (`index.html`, `public/index.html`, `docs/index.html`, `site/index.html`) or configured in `html_a11y.pages` has no `<main>` (or `role="main"`), or no early skip-to-content link in `<body>` (to `#main`, `#content` or another id on the page). A Jekyll page is read with its `{% include %}` files and `layout:`. Offline | site |  |
| `seo-meta` | a full HTML page of a static site lacks a non-empty `<title>`, a meta description, `<html lang>`, a viewport, a canonical link, `og:title`, `og:description`, `og:image` or `twitter:card`. The site folder is the first of `public/`, `site/public/`, `site/`, `static/`, the repo root that holds an HTML page (four folders deep at most). `noindex` pages, 404 or 500 pages, fragments with no `<html>` and `dist/`, `build/`, `node_modules/` are skipped. Tune with `seo_meta.skip` (globs) and `seo_meta.optional` (tag names, for example `["twitter:card"]`). Whole tree | site |  |
| `site-files` | a site folder with an `index.html` (`public/`, `site/public/`, `site/`, `static/`, root; `docs/` is documentation, not a site) has no `robots.txt`, no sitemap (a `*sitemap*.xml` file, or a `Sitemap:` line in `robots.txt`), no `llms.txt`, no favicon (`favicon.ico`, `.png`, `.svg` or a `<link rel="icon">`) or no `404.html`. Only committed files count, so a site generated at build time needs its files committed or the check skipped: `site_files.skip` takes `robots.txt`, `sitemap`, `llms.txt`, `favicon`, `404`. Whole tree | site |  |
| `legal-pages` | the same site folder has no privacy policy page, no terms of service page or no contact address: a file named `privacy` or `privacy-policy`, `terms`, `terms-of-service`, `terms-and-conditions`, `tos` or `contact` (`.html`, `.md`, `.mdx` or a folder with `index.html`), or a link to it (for contact, a `mailto:` link counts) from `index.html`. A Jekyll `index.html` (front matter) is read as served: its `{% include %}` files from `_includes/` and its `layout:` from `_layouts/`. `legal_pages.require` narrows the list (`["privacy"]`; default privacy, terms and contact). Whole tree | site |  |
| `sri-integrity` | mirrors SonarCloud **Web:S5725**. An `.html` file has a `<script src>` or `<link rel="stylesheet">` with an absolute or `//host` address and no `integrity` attribute. Reports by default | site |  |
| `third-party-hosts` | a page the repo serves (`.html`, `.css`, or the HTML and CSS in code strings) loads a font, stylesheet or script from a host that is not ours: `<link rel=stylesheet\|preload\|preconnect…>`, `<script src>`, `@import`, a font `url()`. Google Fonts, Fontshare, unpkg, cdnjs and jsDelivr are the usual ones. Own hosts (flisk.si, flisk.sh) are skipped. A host that must stay goes in `third_party_hosts.allow` of `docs/gel.json` with a `reason` each; an entry with no reason is a finding. `gel fix third-party-hosts` downloads the files with their licences and rewrites the links ([ADR 0022](adr/0022-fonts-and-scripts-are-served-from-our-own-hosts.md)). Reports until the repos pass. Whole tree | site, worker | `gel fix third-party-hosts` |

## Landing page

Can a stranger start in five seconds on a phone. Core.

| Check | Fails when | For | |
| --- | --- | --- | --- |
| `five-second-test` | the first screen of a landing page (`index.html`, `public/index.html`, `docs/index.html`; set `five_second.pages` to change) cannot be understood in five seconds on a phone: no `<h1>`, a headline over 12 words, a lead over 32 words, jargon such as endpoint, inference or MCP in either, or no link or button under the headline. Offline; tune `max_h1_words`, `max_lead_words` and `jargon` under `five_second`. A page drawn by script has no headline in its source: declare `five_second.rendered` (`result`, `max_age_days`) and commit a measurement from `gel five-second --url <page> --write docs/bench/five-second.json --merge` (headless Chrome at 375x812); the first screen the browser drew is judged by the same rules, counting only what a visitor can see (hidden, transparent, off-screen and screen-reader-only text is dropped), a headline covered by a cookie wall or popup fails, and a missing or stale measurement fails. The offline read cannot see CSS: a page that hides its real headline needs the rendered measurement | site |  |
| `cta-label` | the first `<a>`/`<button>` after the first `<h1>` (same pages and 2500-character lookup as `five-second-test`) says nothing about what the visitor gets: its visible label (tags and entities stripped, lowercased) is a bare generic (`sign in`, `sign up`, `log in`, `login`, `submit`, `continue`, `next`, `go`, `click here`, `learn more`, `read more`, `get started`, `more`, `ok`), starts with `sign in`/`sign up`/`log in`/`login`/`continue` ("Sign in with GitHub"), or is longer than 6 words. A label containing the word `free` passes the generic check ("Start free with GitHub", "Get a free API key"). No `<h1>`, no button or an icon-only link is left to `five-second-test`. Tune in `docs/gel.json`: `"cta_label": {"pages": [...], "banned": [...], "max_words": 6}`. Pages drawn by script are read from the same `five_second.rendered` measurement (`docs/bench/five-second.json`, `entries[].html`); a missing or stale measurement is `five-second-test`'s finding, not this one's | site |  |
| `click-map` | the measured click map of a page (`docs/click-map.json`, written by `gel click-map --url <site>/api/clicks?page=home&dev=mobile&days=30 --merge --write docs/click-map.json`) shows a product problem: more than 30% of clicks hit something that does nothing (text that looks like a button, a picture that looks like a link), or the button the page exists for (`click_map.main`) gets under 10% of the clicks. A missing or stale (30 days) measurement is reported too. A page with fewer than 20 clicks is not judged. A click map that answers only its owner (Flisk Analytics: `https://analytics.flisk.si/api/clicks?site=<site>&page=/&dev=mobile&days=30`) needs a key in `GEL_CLICKS_TOKEN`, made at analytics.flisk.si/tokens; it is sent as a Bearer header over https only (plain http just to localhost) and never written to the file. `gel grade` grades the pages bad, passed, good, high or super high by dead clicks and main-button share (high needs phones and computers measured; see `e2e/README.md`). Only for a repo whose `docs/gel.json` has `click_map` | site | opt-in |
| `input-in-viewport` | a phone visitor cannot start: the page's first visible `<input>` or `<textarea>` ends below the first screen (a pitch, banner or animation pushed it down), so they must scroll before they can type. Layout cannot be read from source, so the guard reads a measurement: `gel input-viewport --url https://site --write docs/bench/input-viewport.json` loads the page in headless Chrome at 375x667 and 320x568 (add `--cookie 'a=b'` for a theme or state) and records where the input ends. `docs/gel.json` may declare `input_in_viewport` (`result`, `max_age_days`, `pages`); the guard applies when it is declared or when `index.html`, `public/index.html`, `docs/index.html` or `site/index.html` contain a text input. Missing or stale measurement, no input found, or `bottom` over `height` fails. Archived repos need none | site |  |
| `grasp` | a text a newcomer meets first cannot be read once and repeated back. Judged by default: the `package.json` `description` and the first paragraph of `README.md`. Fails when: the first sentence (the core) is over 25 words; a filler word appears as a whole word (`seamless`, `robust`, `powerful`, `leverage`, `cutting-edge` and 17 more); a description is over 240 characters (a UI string 280; a markdown paragraph has no length limit); a text is empty. A 0-100 score is shown in the report and never fails. Add sources in `docs/gel.json`: `"grasp": {"docs": ["docs/*.md"], "json": [{"file": "src/strings.json", "path": "en.*", "kind": "ui"}], "package_json": true, "readme": true, "core_words": 25, "description_chars": 240, "ui_chars": 280, "banned_extra": []}`. `json` walks string values at `path` (`*` = every key or index); `kind` is `description` (default), `ui` (length only) or `doc` (core only) | any |  |

## Cloudflare Workers

Free plan limits and silent logs. Core.

| Check | Fails when | For | |
| --- | --- | --- | --- |
| `worker-request-budget` | a Cloudflare Worker is eating the free plan's 100,000 requests a day, which takes every Worker on the account down until midnight UTC. An MCP connector answers a handshake (initialize, an initialized notice, tools/list) for every Claude session that has it on: a listing with 1,100 connected accounts cost 50,000 requests a day for about 100 tool calls. Traffic is not in the source, so the guard reads `gel worker-usage --account <id> --write docs/bench/worker-usage.json` (Cloudflare GraphQL; `CLOUDFLARE_API_TOKEN` with Account Analytics: Read; add `--tool-calls citable=100` from the directory's usage page). `docs/gel.json` may declare `worker_budget` (`result`, `max_age_days` 7, `max_share` 0.25 per script, `max_total_share` 0.6, `max_requests_per_tool_call` 50, `scripts`). It applies when declared, or when a wrangler config sits beside a source file that serves `/mcp`. A missing or stale measurement, or a limit crossed, fails. Archived repos need none | worker |  |
| `crawl-trap` | a Cloudflare Worker builds pages from another site's API, one upstream call per address (a template URL such as `https://${lang}.wikipedia.org/...`), and its robots.txt (a committed file, or a string the Worker serves) has `Allow:` for a path prefix: a crawler never runs out of links and spends the account's 100,000 requests a day (GPTBot did this to library.flisk.si on 2026-12-01, 6,000 requests an hour). Applies when a wrangler config exists; fetching the Worker's own route hosts does not count. `docs/gel.json` may list bounded prefixes in `crawl_trap.allow`. `gel fix crawl-trap` and the nightly autofix open the PR that turns the `Allow:` into `Disallow:` (a person merges it) | worker | `gel fix crawl-trap` |
| `crawl-loop` | a Worker's page links to its own search with words taken from the page (a video page with "More like this" -> `/?q=<the title>`), written in place or through a name defined with such an address. Each search lists more pages with the same link, so a crawler that ignores robots.txt follows them without end and every step is a Worker request (videos.flisk.si, 2026-12-23, ADR 0041). A link that repeats the visitor's own search (`q`) or a fixed word is fine. `gel fix crawl-loop` and the nightly loop make each one a form button that leads to the same address; `gel:crawl-loop-ok <reason>` on the line above keeps a link | worker | `gel fix crawl-loop` |
| `wrangler-observability` | `wrangler.toml`, `wrangler.json` or `wrangler.jsonc` exists and neither `observability.enabled` nor `observability.logs.enabled` is true, so production Worker logs are not kept. `gel fix` turns them on without a record of every request. Offline, reads the config only. Repos with no wrangler configuration file are skipped | worker | `gel fix wrangler-observability` |

## Agents

What an agent reads before it uses your product. Core.

| Check | Fails when | For | |
| --- | --- | --- | --- |
| `gitattributes-eol` | a `.gitattributes` line-ending rule (`text`, `text=auto`, `eol=crlf`, `crlf`, `-binary`) lacks `eol=lf` as its only eol setting, or a file has more than 256 such rules. The Claude plugin directory refuses a repo before scanning it for these, even for `* text=auto`. `-text`, `-crlf` and bare `binary` are fine. Offline, whole tree | any |  |
| `agent-readiness` | a site's agent-discovery files contradict each other: `llms.txt` or `llms-full.txt` advertises a remote MCP server (`https://host/mcp`) but there is no `.well-known/mcp-server-card.json`, `.well-known/mcp/server-card.json` or `.well-known/ai-catalog.json`; a published Server Card (MCP Server Card draft) lacks `$schema`, `name`, `version`, `description` or an https `remotes[].url`; an `ai-catalog.json` is empty or an entry has neither `url` nor `data`; a published `agent-card.json` has no description or no https `supportedInterfaces` (never required: a site with no agent publishes none); or a Jekyll `_config.yml` does not `include: .well-known`, so the files would 404. Offline, whole tree | site, mcp |  |
| `agent-surface` | the files an agent reads before it trusts or integrates with a site are missing or hollow, judged only where the site already publishes them: an Organization in JSON-LD without `contactPoint` (contactType + email) or an address (`PostalAddress`); an `llms.txt` over 200 characters with no "When to use" section; code that serves `text/markdown` but sets no `Vary: Accept` or has no Markdown 404 branch; or `/about`, `/contact`/`/privacy` pages under 500 characters (and no `/about` when the others exist). Follows the Is Agentic readiness checks. Offline, whole tree | site, worker |  |
| `mcp-server` | a repo that routes `/mcp`, or declares `mcp_server` in `docs/gel.json`, has a server that directories and clients cannot verify. From source: a tool definition (`name` with an `inputSchema`, or `registerTool("name", {...})`) with no `title`, no `annotations`, or a `description` under `min_description` characters (default 20, Tedix's bar); a list in `capabilities` (`resources`, `prompts`) with no `"resources/list"` or `"prompts/list"` handler; nothing answers `"initialize"` or `"server/discover"` (the handshake checks are skipped when `package.json` depends on `@modelcontextprotocol/sdk` or `/server`). From a probe: no `mcp_server.url`, no `docs/bench/mcp-probe.json` (written by `gel mcp-probe --url <url> --write docs/bench/mcp-probe.json`, which connects the way a scanner does and never calls a tool), a probe older than `max_age_days` (default 7) or of another URL, a required step that failed, a 403 from a WAF, no tools listed, or a live tool with a short description. Config: `"mcp_server": {"url": "https://host/mcp", "result": "docs/bench/mcp-probe.json", "max_age_days": 7, "min_description": 20}`. `gel fix mcp-server` probes again, takes unanswered lists out of `capabilities`, and has a model write missing titles, short descriptions and annotations (`FLISK_INFERENCE_KEY` or `ANTHROPIC_API_KEY`). It also reports a live server that answers only the legacy `initialize` (no `server/discover`). Lessons behind each rule: [mcp-connectors.md](mcp-connectors.md) | mcp | `gel fix mcp-server` |
| `directory-policy` | a Claude plugin repo would push a version the plugin directory refuses or holds for a person. Plugin folders are found by `.claude-plugin/plugin.json`; the guard matches words, offline. **Rule 1 `text-changed`** (changed plugin prose only: `skills/**/SKILL.md`, `commands/**/*.md`, `agents/**/*.md`, `README.md`; a push scan reads all): code blocks; install or download words and shell commands; `npm`, `npx`, `pnpm`, `yarn`, `bunx`, `pip`, `brew`, `cargo`, `curl`, `wget`; `.env`, `credentials.json`, `settings.json`, `~/.ssh`; `$TOKEN`-style variables; URLs, bare domains and file names such as `robots.txt`; hook names (`PreToolUse`...); `CLAUDE.md`, `AGENTS.md`; `--allowedTools` and other options; steps that start another agent; `${user_config.x}`; HTML codes such as `&#39;`; `window.location`; snake_case tool names in code format; links that are not plain `[text](target)`. **Rule 2 `needs-approval`** (every plugin file, always): sends data elsewhere, a key on a line with a URL, fetches instructions, `npx`/`bunx`/`pip install` of a package, `/plugin install`, `claude plugin`, `marketplace add`, and lasting changes (`~/.zshrc`, `launchctl`, `crontab`, `npm i -g`, `sudo`). **Rule 3 `plugin-json`**: a `plugin.json` field outside the standard and listing fields. Each finding has file:line, the rule and a one-line fix. It can flag harmless text, so it reports by default. Tune with `directory_policy` (`allow_fields`, `skip` path prefixes). `gel fix directory-policy` (nightly loop and `gel-fix`) rewrites only the safe cases: HTML codes, `robots.txt`/`llms.txt`/`sitemap.xml`, example addresses, snake_case tool names, link syntax. Whole tree | plugin | `gel fix directory-policy` |

## AI

Where models touch the code. Core.

| Check | Fails when | For | |
| --- | --- | --- | --- |
| `model-deprecation` | a non-test, non-markdown source file contains a hardcoded AI model id (`@cf/...`, `gpt-...`, `claude-...`, `gemini-...`) that a provider has retired or is retiring within N days (default 30), based on `guards/model-deprecation/models.json` (id, provider, retireOn, replacement) | ai |  |
| `llm-surface` | finds every place a repo touches an LLM and tracks it in `docs/llm-surface.json`: pre-prompts (`role: 'system'`, `SYSTEM`/`PROMPT` constants and templates), outside text interpolated into a prompt (with its length cap, fence and source label), model calls (`env.AI.run`, `chat/completions`, `api.anthropic.com`, `/v1/messages`) and where the answer goes (to the user: `Response`, `emit`, `send`, streams; into an action: `run`, `write`, `share`, `fetch`, `exec`). Flags a pre-prompt with no safety block or no refusal path, outside text with no fence, an answer that reaches an action with no confirm or taint step within 10 lines, and an answer sent to the user with no scrub. Fails a pull request that adds or changes a prompt, input, call or sink without updating the inventory (a push scan reports any drift). It is static and heuristic: accept a finding by adding `"accepted": "<reason>"` to that entry. `gel llm-surface [--write] [--json]` prints or writes the inventory. A safety block kept in a constant (`${SAFETY}`) counts for each prompt that includes it, also when the prompt's file imports it. A call entry records its `model` when the code names it. Opt-in: with `"redteam": {"date": "...", "models": [...]}` in the inventory, a call to a model outside that list, or one that cannot be read, is flagged. `llm_surface.ignore` skips files, `llm_surface.drift: false` keeps only the findings. | ai |  |

## Flisk: delivery

Files and workflows every Flisk repository shares. House: Flisk.

| Check | Fails when | For | |
| --- | --- | --- | --- |
| `shared-ci` | in a flisk-sh repo, a workflow deploys a Worker without `flisk-sh/.github`'s `deploy-worker.yml` (a bare `wrangler deploy`, `wrangler-action`, `run deploy`, or a `wrangler deploy` inside an `actions/safe-deploy` step; `safe-deploy` alone stays fine for a site or Pages deploy), or publishes (`npm publish`, `gh release create`, a pushed image) in a job that does not `needs:` a job using `release-gate.yml`. Outside flisk-sh it says nothing. Blocks by default, and a pin bump never lowers it ([ADR-0009](adr/0009-deploy-and-release-go-through-the-shared-ci.md)) | workflows | blocks by default |
| `shared-files` | a file used by several repos has one source in flisk-sh/gel (`templates/shared/<name>`). A copy is that text under a first line `// gel:shared <name> <hash>`, in a script or a `.jsonc` file. Reported when the copy was edited by hand (the text no longer matches its hash), is stale (GEL has a newer source) or names a source GEL does not have. `gel fix shared-files` rewrites the copy; `node scripts/sync-shared-files.mjs --check` keeps the hashes in `house/flisk/shared-files/manifest.mjs` current in GEL itself. Judged on the whole tree. | any | `gel fix shared-files` |

## Flisk: site

The header, the legal pages and the buttons of a Flisk site. House: Flisk.

| Check | Fails when | For | |
| --- | --- | --- | --- |
| `next-cta` | a landing page (same pages as `five-second-test`; `next_cta.pages` changes them) does not mark its single most likely next action. Fails when no element has `data-next-cta`; more than one has it; the marked element lacks the class (`next_cta.class`, default `next-cta`); the marked element is not the first `<a>`, `<button>`, `<input>` or `<textarea>` after the first `<h1>`; or the page defines no CSS for the class (inline `<style>` or a repo stylesheet linked with `<link rel="stylesheet">`) with an `animation` and a `prefers-reduced-motion` rule. A page with no `<h1>` is left to `five-second-test`. `next_cta.rendered` (`{ "result": "docs/bench/five-second.json" }`) also judges the DOM a browser drew, for pages drawn by script (markup rules only). Copy the CSS from [next-cta.css](next-cta.css): a conic-gradient border spun with `@property`, colors from CSS variables, static under reduced motion. For an Astryx or other design-system page, put the class in the theme layer, not in one page | site |  |
| `shared-legal-pages` | a Flisk site (it loads the shared bar, stylesheet or analytics) keeps its own privacy, terms, about or contact page, or links one (ADR 0023). Reports; the `shared-pages` batch producer moves it to flisk.si | site, worker |  |
| `site-chrome` | a page of a Flisk site has no shared Flisk bar (the header), ADR 0030. Blocks; the `site-chrome` batch producer adds it, and a footer where the page has none. A page that must stay bare says `gel:no-site-chrome <reason>` | site, worker | blocks by default |
| `privacy-page` | a Worker repo (`wrangler.toml`, `.json` or `.jsonc` at the root, no `index.html` site: `legal-pages` judges those) serves its pages from code and has none of: `PRIVACY.md` at the root, `docs/privacy.md`, a `/privacy` route in the code. A `PRIVACY.md` GEL generated (marker `gel:privacy facts=<hash>`) is reported when the code's facts changed since and the page's words would change with them (not for a new order, date or wording of a lifetime); one a person wrote is never judged. `gel fix privacy-page` writes `PRIVACY.md` from facts only: tables and columns (any `.sql` file, and `CREATE TABLE` in code), `wrangler` bindings (D1, KV, R2, Durable Objects, queues; names only), `localStorage`, `sessionStorage` and IndexedDB keys, cookie names and how long each cookie is kept (a literal `Max-Age` or one from a constant, a default or a helper's callers), hosts the code calls (`fetch`) or loads (`<script src>`), public wording, sign-in via login.flisk.si, an issues link; a fact GEL cannot read is said to be unread (never "nothing is stored"). Listing URL: `https://github.com/<owner>/<repo>/blob/main/PRIVACY.md`. Set `privacy_page.skip` for a private repo. Whole tree | worker | `gel fix privacy-page` |

## Flisk: product

How Flisk measures a product. House: Flisk.

| Check | Fails when | For | |
| --- | --- | --- | --- |
| `status-declared` | opt-in: `docs/gel.json` exists and has no `status` (production, active, experimental, archived) or no `owner`, or an `active` repo has had no commit for `stale_after_days` (default 365, needs `ctx.lastCommitAt`), or an `active` or `production` repo whose README, landing `index.html` (up to 4 folders deep) or landing source (`page`, `strings`, `landing`, `home`, `console`, `copy`, `i18n`, `content` .js/.ts, string literals only) still says beta, alpha, preview or early access | any |  |
| `north-star` | opt-in (a repo with no `docs/gel.json` is skipped): the repo's one measured headline metric is missing, stale or not met. `docs/gel.json` declares `north_star` with a `metric`, a `baseline`, a `target` (`{"ratio": 8, "better": "lower"}`), an `evidence` (how it is measured: a repo file or https link) and a `result` file (`{"value": 2.5, "baseline": 26.1, "unit": "s", "measuredAt": "..."}`). The guard fails when the result is not in the repo, is older than `max_age_days` (default 30), or `baseline / value` (`value / baseline` for `"higher"`) is under the target ratio. A claim with no number gets no pass. `gel north-star --measure` runs your `measure` command, writes `result` and exits 1 when the target is not met, so a bench workflow can gate on it. When the measure itself exits non-zero but printed a number, the number is still written (and published), the run still exits 1, and the measure's `problem` field is printed: the measure may know something the ratio cannot (a page that scrolls sideways). A measure that finds nothing prints `"value": null` with a `problem` and gel exits 2 showing it. Archived repos need none | any | opt-in |
| `product-brief` | opt-in (applies when `docs/gel.json` has `brief` or a `north_star`): a product has not answered the six plain questions (what, who, why, how, where, when), or an answer has no number behind it. `brief` holds one entry per question with an `answer` (three words or more), a `metric`, a number `target` and optionally `"better": "lower"`; `docs/brief.json` (or `brief.result`) holds one measured number per question: `{"who": {"value": 0, "measuredAt": "2026-11-20", "source": "https://..."}}`. The guard fails when a question has no answer, metric or target, the same sentence answers two questions, a number is missing, has no `source` (a repo file or https link) or is older than `brief.max_age_days` (default 30). A target that is not met yet is not a failure: zero paying teams is an honest number. `gel brief` prints the six rows with MET or NOT MET; `gel grade` grades the brief bad, passed, good (3 of 6 targets met), high (5) or super high (6, all measured within 7 days). Archived repos need none | any | opt-in |
| `ice-score` | an ICE table in a Markdown file (columns `I`/`Impact`, `C`/`Confidence`, `E`/`Ease` and `ICE`) does not hold up: a score is not a whole number from 1 to 10; `ICE` does not follow the table's formula (impact x confidence x ease, or their average: a table uses whichever most of its rows use, and a row that follows neither, or a table that mixes the two, is reported); a row in a later phase (`P1`, `P2`, `Later`) outscores a row in an earlier one (`P0`), so the build order contradicts the scores; or a confidence of 7 or more has no evidence (no link in the row and nothing in an `Evidence`, `Source` or `Proof` column). Blank template rows (`/10`, `[1-10]`), struck-through rows and tables inside a code fence are skipped. `gel grade` grades the tables bad, passed, good, high or super high by how many rows carry evidence. `"ice": {"evidence_from": 8}` in `docs/gel.json` moves the confidence that needs evidence (11 switches that rule off) | any |  |
| `endowment` | opt-in (applies only when `docs/gel.json` has `endowment`): a logged-out visitor of the landing page gets nothing of their own. The scheduled visit (`gel endowment`, published to the `endowment` branch) is missing or older than `max_age_days`, found no box to type into, or what it typed was gone on the return visit. See [docs/endowment](endowment/README.md) | site | opt-in |
<!-- /gel:guards -->

`migrations-append-only`, `api-contract`, `tests-with-change` and `adr-required` compare a pull request with its base branch, so they run on pull requests only; a push scan passes them. `api-contract` reads a spec it understands and skips one it does not (YAML anchors, for example) rather than guess.


### next-cta recipe

Mark one element per page and copy [next-cta.css](next-cta.css):

```html
<h1>Run your AI for free</h1>
<a class="next-cta" data-next-cta href="/key">Get a free API key</a>
```

```css
@property --next-cta-angle { syntax: "<angle>"; inherits: false; initial-value: 0deg; }

.next-cta {
  --next-cta-1: var(--accent, currentColor);
  --next-cta-2: var(--accent-2, var(--next-cta-1));
  --next-cta-3: var(--accent-3, var(--next-cta-2));
  --next-cta-fill: var(--surface, Canvas);
  border: 2px solid transparent;
  border-radius: var(--radius, 8px);
  background:
    linear-gradient(var(--next-cta-fill), var(--next-cta-fill)) padding-box,
    conic-gradient(from var(--next-cta-angle), var(--next-cta-1), var(--next-cta-2), var(--next-cta-3), var(--next-cta-1)) border-box;
  animation: next-cta-spin 3s linear infinite;
}

@keyframes next-cta-spin { to { --next-cta-angle: 360deg; } }

/* Motion off: keep the marker, stop the spin. */
@media (prefers-reduced-motion: reduce) {
  .next-cta { animation: none; }
}
```
