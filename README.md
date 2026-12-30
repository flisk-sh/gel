# GEL: Guard, Eval, Loop

GEL checks every pull request for what AI coding agents and tired people ship by mistake. It finds leaked keys, open workflow tokens, edited migrations, breaking API changes, and "all tests pass" claims beside a red check.

It only speaks up about real problems: a leak, an open door or a broken thing. Rules about style and process stay off until you ask for them.

It works on any repository, on GitHub or in a folder on your computer. It is free and open source, has no dependencies, and needs no account, server or AI model.

## Try it in one minute

With Node 20 or newer, in any repository:

```bash
npx github:flisk-sh/gel run --root .
```

It changes nothing. It prints a table of what it found, counts the checks that passed or do not apply to your repository, then shows the first findings of each.

## Add it to your repository

```bash
npx github:flisk-sh/gel init --root .
```

This writes two files: `.github/workflows/gel.yml` and `docs/gel.json`. Commit them. GEL now runs on every pull request in **report mode**: it shows what it finds and blocks nothing.

When you trust what it shows, change `"mode": "report"` to `"mode": "block"` in `docs/gel.json`. From then on a finding fails the check.

Or add it as a step in a workflow you already have:

```yaml
- uses: actions/checkout@v4   # pin it to a SHA; GEL will tell you
  with: { fetch-depth: 0 }
- uses: flisk-sh/gel@v1
```

## What runs out of the box

| Check | Finds |
| --- | --- |
| `secret-scan` | keys and private keys in your files (blocks) |
| `public-env-secrets` | a secret the bundler ships to the browser (blocks) |
| `conflict-markers` | leftover Git conflict markers (blocks) |
| `workflow-permissions` | a workflow with an open token (blocks) |
| `workflow-checkout-safety` | a checkout that hands credentials to untrusted code |
| `workflow-pipe-to-shell` | a download piped straight into a shell |
| `docker-env-secret` | a secret baked into a Docker image |
| `bidi-chars` | hidden characters that make code read differently |
| `migrations-append-only` | an already merged database migration was edited |
| `api-contract` | an API change that breaks existing clients |
| `done-without-green` | a pull request that says all tests pass while one is red |
| `house-rules` | your own rules, if you write them |

Those marked "blocks" fail the check even before you configure anything. The rest report. Every other check is off until you name it under `"guards"`, write its settings in `docs/gel.json`, or set `"preset": "all"`.

`@v1` is a moving tag, so you get new checks without a change on your side. A new check only reports until you ask for more. Pin a commit SHA to freeze the version.

## Keep dependencies moving

Ten more lines merge the Dependabot pull requests that are green and small: [docs/dependabot-merge.md](docs/dependabot-merge.md).

## Make it yours

Everything is optional and lives in `docs/gel.json`:

```json
{
  "mode": "block",
  "guards": { "pinned-actions": "block", "dead-links": "report" },
  "ignore": ["vendor/**"],
  "trusted_owners": ["your-org"]
}
```

| You want to | Write |
| --- | --- |
| run every check | `"preset": "all"` |
| add a check | `"guards": {"<check>": "report"}` |
| stop one check from running | `"guards": {"<check>": "off"}` |
| see a check without failing the build | `"guards": {"<check>": "report"}` (the same line) |
| make one check block while the rest report | `"enforce": ["<check>"]` |
| set a whole group at once, such as all workflow checks | `"guards": {"workflow-safety": "block"}` ([ADR 0089](docs/adr/0089-a-guards-name-stands-for-its-checks.md)) |
| skip files | `"ignore": ["vendor/**"]` |
| let an owner's actions be used by tag | `"trusted_owners": ["your-org"]` (your own is always trusted) |

A level in `"guards"` wins over `"mode"` for that check, except that `"mode": "report"` keeps everything from blocking apart from `"enforce"`. A check added since 2026-12-27 reports until you name it, also under `"mode": "block"` ([ADR 0086](docs/adr/0086-a-new-check-reports-until-somebody-asks-for-more.md)).

### Your own rules

Put them in one file of data, `docs/house.json`. No code to write:

```json
{
  "rules": [
    { "exists": "CODEOWNERS" },
    { "files": "src/**", "mustNot": "console.log", "why": "use the logger" },
    { "files": "**/Dockerfile", "must": "USER ", "why": "never run as root" }
  ],
  "block": ["house-rules"]
}
```

A rule says a file must exist, or that files must or must not contain a text. `"block"` lists what fails the build, and `"settings"` can give values to checks, such as `{"own_hosts": ["example.com"]}`. A pull request is judged by the file on its base branch, so it cannot loosen its own rules ([ADR 0091](docs/adr/0091-a-house-of-your-own-is-one-file-of-data.md)).

### Settings from CI inputs

The action and the reusable workflow take the same optional inputs, so you can set GEL up without `docs/gel.json`, or change it for one workflow:

| Input | Value |
| --- | --- |
| `mode` | `report` or `block`; overrides `mode` in the file |
| `block`, `report`, `off` | guard names, separated by commas, spaces or newlines |
| `config` | a JSON object with any `docs/gel.json` keys |

```yaml
    uses: flisk-sh/gel/.github/workflows/gel.yml@v1
    with:
      gel_ref: v1
      mode: block
      off: "dead-links, ice-score"
      config: '{"ignore": ["vendor/**"]}'
```

- Order: `config` is merged over the file (objects merge key by key, arrays and single values replace), then `mode` replaces the mode, then `block`, `report` and `off` set those guards. The three lists win over everything, including `"mode": "report"`.
- `config` follows the same level rules as the file. Without a `mode`, a guard listed as `"block"` under `"guards"` only reports (except the guards that block by default, which keep blocking), so set `mode` too or use the `block` input.
- The run fails on an unknown guard name or `config` key, a guard in two lists, a bad mode or level, or a `config` that is not a JSON object.
- The run prints which inputs apply, the whole `config` value, and every guard whose level differs from what the file alone gives, marking the lowered ones. The run record keeps the same under `inputs`.
- **If you pin a commit, pin the same one in `uses` and `gel_ref`.** An engine older than the inputs ignores them without a word.
- Locally the same settings are the env vars `GEL_MODE`, `GEL_BLOCK`, `GEL_REPORT`, `GEL_OFF` and `GEL_CONFIG`.

## What it checks

<!-- gel:guards -->
**Core**: 20 guards with 99 checks

| Guard | Finds |
| --- | --- |
| Secrets | `secret-scan` AWS, GitHub, Anthropic, OpenAI, Stripe, Slack keys and private key blocks<br>`public-env-secrets` A secret-named variable the bundler ships to the browser |
| Honest pull requests | `done-without-green` The PR says all checks pass while one is red<br>`said-untested` The pull request says itself that it was not tried<br>`stale-base` The branch predates a change to CI or scoring on main<br>`checks-green` Another check on the last commit is red or misconfigured |
| Workflow safety | `pinned-actions` Another org's action used by tag instead of a commit SHA<br>`workflow-permissions` No token scope, write-all, or a fork's code under pull_request_target<br>`workflow-timeouts` Jobs with no timeout-minutes, so a hang runs six hours<br>`curl-https-only` curl calls that do not force HTTPS<br>`workflow-checkout-safety` Checkouts that keep credentials or fetch the PR head in a risky trigger<br>`workflow-job-permissions` Write scopes granted to the whole workflow<br>`workflow-pipe-to-shell` curl piped into a shell in a workflow |
| Installs | `frozen-install` Installs that can drift from the lockfile<br>`stale-lockfile` A bun.lock behind its package.json<br>`dependabot-lockfile` Dependabot told to use npm where the lockfile is Bun's<br>`install-ignore-scripts` Package installs in CI that still run lifecycle scripts<br>`workflow-global-install` Global installs in CI with scripts on or no fixed version<br>`redundant-npm-install` A release job that installs an npm its Node already ships<br>`shell-install-scripts` Shell scripts that install packages with lifecycle scripts on |
| Leftovers | `conflict-markers` Git conflict markers left in a file<br>`bidi-chars` Hidden direction characters that make code read differently<br>`debug-statements` A debugger, dump or print left in shipped code |
| Tests | `tests-with-change` Product code changed and no test did<br>`browser-tests-run` Browser tests that no pull request runs<br>`change-verified` The project's own install, build and test did not pass<br>`perf-budget` A named benchmark got worse than its budget<br>`risk-history` A touched file with a history of trouble<br>`repeat-fix` A repeat fix on a file that adds no new test |
| Migrations | `migrations-append-only` A migration already on main was edited, renamed or deleted |
| API | `api-contract` An OpenAPI change that breaks an existing client<br>`api-spec` An API with no OpenAPI file, or one that leaves out what a program needs<br>`api-version` A new API whose addresses carry no version<br>`api-key` A key or password that travels in the address of an API<br>`api-errors` Errors that look different from call to call, or don't say when to come back<br>`api-shape` A new API that mixes two styles of names, or answers with a bare list<br>`api-sunset` A deprecated call of an API that does not say when it ends<br>`api-routes` An API description that no test compares with the routes |
| Decisions | `adr-required` A sensitive path changed with no decision record |
| Repo basics | `dead-links` Links to files that are not in the repo<br>`repo-health` No LICENSE, SECURITY, CONTRIBUTING or CODEOWNERS<br>`dependabot-config` An ecosystem in use that Dependabot does not cover<br>`package-metadata` A package.json without license, engines, description or repository<br>`env-example-parity` Code reads a variable the .env.example does not list<br>`security-txt-expiry` A security contact that is about to expire<br>`house-rules` A rule of your own house is not kept<br>`mixed-words` One thing with two names, such as teamId and orgId |
| Docker | `docker-hardening` Dockerfiles that run install scripts, copy everything or run as root<br>`docker-env-secret` Secrets set with ENV or ARG in a Dockerfile<br>`docker-pip-binary` pip install in a Dockerfile that can run setup scripts |
| Code safety | `sonar-patterns` Bash tests and regexes that SonarCloud flags<br>`log-injection` Log calls that print unchecked outside input<br>`os-command-path` Commands that PATH picks, by bare name<br>`js-regex-backtracking` Slow backtracking regexes in JavaScript files<br>`html-sanitization` Tag filters and URL checks that are easy to get around<br>`hardcoded-ip` IP addresses written into the code<br>`cleartext-url` Unencrypted HTTP URLs in code and workflows<br>`insecure-random` Predictable random numbers where a secret may be needed<br>`public-tmp-dir` Fixed paths in the shared temp directory |
| Code traps | `vite-client-types` Vite TypeScript apps with no vite/client types<br>`file-url-path` File paths that break in a folder with a space<br>`path-split` File paths cut at "/", which Windows does not write<br>`path-outside` Path checks that refuse names like ..assets<br>`event-key` Key handlers that break when a browser fills in a form<br>`unread-page` Check lists read only one page long |
| Release | `release-integrity` A release with no changelog entry, red check or checksums<br>`deploy-delivered` A deploy workflow that can go green without deploying |
| Merge queue | `queue-merge-group-parity` A required check that does not run on merge_group<br>`queue-cost-budget` A wide merge_group matrix that reruns everything<br>`queue-main-duplicates` The commit the queue tested is tested again on main<br>`queue-required-satisfiable` A required check or rule that can never be satisfied |
| Site | `worker-site-hygiene` Too many fonts, no touch icon, or a page over its byte budget<br>`html-a11y-basics` No main landmark, skip link or labelled controls<br>`seo-meta` A page with no title, description, canonical or social tags<br>`site-files` No robots.txt, sitemap or llms.txt<br>`legal-pages` No privacy policy, terms or contact address<br>`sri-integrity` Script and style tags from other hosts with no integrity hash<br>`third-party-hosts` Fonts, styles and scripts loaded from another company's host |
| Landing page | `five-second-test` The first screen needs more than five seconds to understand<br>`cta-label` The first button says nothing about what you get<br>`click-map` Measured clicks show a dead button or a missed target<br>`input-in-viewport` The first input is below the fold on a phone<br>`grasp` A README or description a newcomer cannot repeat back<br>`main-input-autofocus` A page opens without the cursor in its main box, so every visitor has to click first |
| Cloudflare Workers | `worker-request-budget` A Worker eating the 100,000 requests a day free limit<br>`crawl-trap` robots.txt invites crawlers into pages proxied from another API<br>`crawl-loop` A page links to its own search with words from the page, so a crawler never runs out of links<br>`wrangler-observability` Production Worker logs are switched off<br>`error-log-keeps-message` An error log in a Worker that can lose the error's message<br>`worker-date` Workers with an old compatibility date |
| Agents | `gitattributes-eol` Line-ending rules that break the plugin directory<br>`agent-readiness` llms.txt promises an MCP server the site does not describe<br>`agent-surface` The JSON-LD, llms.txt or trust pages an agent reads are missing or hollow<br>`mcp-server` MCP servers that directories cannot verify<br>`directory-policy` Plugin text the Claude plugin directory would hold back<br>`mcp-address` MCP servers published under a retired or second address<br>`mcp-versions` MCP servers that offer the wrong protocol versions |
| AI | `model-deprecation` A hardcoded model id a provider is retiring<br>`llm-surface` Every prompt and outside text that reaches a model, tracked |

<details><summary>House: Flisk: 3 guards with 16 checks, only for Flisk's own repositories</summary>

| Guard | Finds |
| --- | --- |
| Flisk: delivery | `shared-ci` A flisk-sh deploy or release that skips the shared CI<br>`shared-files` A file shared between repos was pasted or edited by hand and drifted from its source<br>`mistake-kept` A fix that does not say what keeps its mistake away |
| Flisk: site | `next-cta` No single, marked next action<br>`shared-legal-pages` A Flisk site with its own privacy, terms, about or contact page<br>`menu-rows` Side menus with a wrong or missing row, picture or page<br>`site-chrome` A Flisk page without the shared header<br>`privacy-page` A Worker with no privacy page, or a stale one<br>`similar-picks` A list whose entries lead nowhere next |
| Flisk: product | `status-declared` No declared status and owner, or an active repo gone quiet<br>`north-star` The one headline metric is missing, stale or not met<br>`product-brief` What, who, why, how, where, when: unanswered or without a number<br>`ice-score` An ICE table whose scores or math do not hold up<br>`endowment` A logged-out visitor gets nothing of their own, or it is gone on return<br>`chase-next` What a live product lacks for its next stage<br>`program-access` A site a person can use and a program can't |

</details>
<!-- /gel:guards -->

[docs/guards.md](docs/guards.md) has the exact rules, options and edge cases. Checks with nothing to look at in your repository, such as a Docker check without a Dockerfile, do not apply and are never counted as a pass. `migrations-append-only`, `api-contract`, `tests-with-change`, `adr-required` and `stale-base` compare a pull request with its base, so a scan of a folder passes them.

The folded list above is the **Flisk house**: checks of the company that builds GEL, about its own sites and shared files. They do not run in your repository unless you name one.

## Fix, record, and the rest

- **Automatic fixes.** Copy [templates/gel-fix-caller.yml](templates/gel-fix-caller.yml) and add the secret `GEL_AUTOFIX_GITHUB_TOKEN`. When a pull request from the same repository fails a check GEL can fix offline, it pushes one fix commit that touches only files the pull request already changes. Locally, `gel fix <check>` does the same.
- **Many repositories.** From a clone, `node scripts/rollout.mjs --org your-org` shows which would get GEL, and `--apply` opens one report-only pull request in each (needs `gh` signed in).
- **The record.** Each run appends one JSON line to `gel-record.jsonl`, so you can see which checks were right before you make them block.
- **Risk lanes.** GEL labels a change **A** (docs and tests), **B** (product code) or **C** (workflows, secrets, auth, payment, migrations, deploy config: a person should approve) from the changed files.
- **Teach it.** [docs/teaching.md](docs/teaching.md) goes from a mistake you repaired by hand to a check or a fixer that keeps it away.
- **More.** [docs/guards.md](docs/guards.md) has the exact rule of every check. [docs/loops.md](docs/loops.md) covers scheduled measurements, precision reports and fix jobs.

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

### The level does not make GEL find more

`report` or `block` only decides what happens to a finding: `block` fails the job, `report` does not. It never changes what GEL looks for. A guard finds only the thing it checks, so a green GEL means "none of the guards found their thing", not "this pull request is correct".

What GEL does not find, even with every guard on `block`:

- Whether the change is right. It does not run your code, so a logic bug or a slowdown passes. `tests-with-change` only asks that a test file changed, not that a test covers the change.
- Whether another check is red or misconfigured. A failing SonarCloud check, or a Sonar project that does not exist, is not a GEL finding. `sonar-patterns` only scans the code for risky regex shapes.
- Whether a deploy really deployed. A workflow that skips because a secret is unset still ends green.

Treat `block` as "a known hygiene or safety rule is enforced", and keep your tests, build and other required checks for correctness.

Each run appends one JSON line to `gel-record.jsonl`: repo, commit, lane, each guard's result, its first 10 findings and the time. That record is how you decide to promote a guard.

## What GEL does not do

- It does not replace a code scanner, dependency review or a test suite. It checks the repo and PR facts those tools do not look at.
- It reads files and PR metadata. The guards themselves never run your code, and GEL cannot judge whether a change is correct in general. The opt-in `gel verify` and `gel perf` steps do run the build, the tests and the benchmark you name in `docs/gel.json`, and `change-verified` then asks the one question a machine can answer: do the tests notice this change. On Windows these commands use the POSIX shell from a standard Git for Windows installation.
- It never promotes a guard to `block` on its own. A person edits `docs/gel.json`, and that edit is lane C.
- The five-second and phone-input guards read a committed browser measurement, because layout cannot be read from source.

## How the guards are tested

Each guard has `guards/<name>/cases.json`, labelled good and bad. `node bin/gel.mjs selftest` must catch every bad case and pass every good one, or GEL's own CI fails. Every false alarm the bench found became a case first, then a fix.

## Status

Built by [Flisk](https://github.com/flisk-sh), which runs it on its own repositories ([what that looks like](docs/flisk.md)). It is not on npm; use it as an Action, with `npx github:flisk-sh/gel`, or from a clone. Versions: [GitHub releases](https://github.com/flisk-sh/gel/releases).

## License

MIT. See [LICENSE](LICENSE).
