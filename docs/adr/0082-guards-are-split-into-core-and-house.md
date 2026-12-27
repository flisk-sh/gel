# 0082. Guards are split into Core, for everyone, and House, for one organisation

Date: 2026-12-27. Status: accepted by the owner on 2026-12-27, with the recommended [choices](#choices). Built so far: steps 1 to 7.

## Context

The owner's words: the list of rules grows a lot, some fit only certain scripts and some should be generic, there should be a public set and a custom
set, and nothing says how the API of a product should look. (GEL calls such a rule a **guard**.)

### The count

Folders in `guards/` on `main`, from git history. No guard was ever removed.

| Moment | Guards |
| --- | --- |
| 2026-11-16, first commit | 4 |
| 2026-11-16, end of the day | 7 |
| 2026-11-30 | 55 |
| 2026-12-13, two weeks ago | 57 |
| 2026-12-20, end of the day | 78 |
| 2026-12-27, today | **93** |

So "about 100 now" is close. "Five two weeks ago" was true only on the first day, six weeks ago; two weeks ago there were 57.
The growth is real all the same: 36 guards in the ten days from 2026-12-18, after almost none in the two weeks before.

### Why it grows

- **A stricter check has to be a new guard** ([ADR 0001](0001-new-checks-ship-as-report-guards.md)), because a guard has one level for everything it checks. So there are four guards on
  installing packages and two on the same slow regular expressions.
- **One guard for each SonarCloud or CodeQL rule.** 20 of the 93 say in their first lines that they mirror one, 16 of them among the last 36.
- **One review comment is enough.** `file-url-path`, `path-outside` and `unread-page`, all from 2026-12-26, each name one pull request as their origin.
- **Nothing leaves**, and nothing counts.

### What it costs

- A person can't tell what matters. The README says "33 checks" in one place and "all 34 guards" in another.
- A new guard is added by hand in eight steps ([adding.md](../adding.md)), and the pin bump adds a line for it to `docs/gel.json` of every repository in `block` mode. This repository's file lists 46.
- **A guard that has nothing to look at says `pass`.** A repository without a Dockerfile passes three Docker guards. So nobody can say which guards are of use where, or which are of no use anywhere.
- Flisk's own rules ship to strangers. `shared-ci` and `site-chrome` are in the list that blocks by default, and `third-party-hosts` has `flisk.si` written into its code.

Speed is not a cost yet: all guards take about one second on this repository.

## Decision

### 1. Two sets: Core and House

| | **Core** | **House** |
| --- | --- | --- |
| Short | True in any company | How we do it here |
| Test | Would a stranger thank us for this finding? | Does it only make sense if you know the company? |
| Who gets it | Everyone who runs GEL | Repositories of that organisation |
| Where | `guards/` | `house/<name>/`; ours is `house/flisk/` |
| Can block by default | Only for a leaked key, an open token, or a broken file | Whatever the house decides |

As in "house rules": every company can have a house, and Flisk's is the first.

**Core holds the check, House holds the value.** Where a check is generic and only a name in it is ours, it stays in Core and reads the name from the house
settings: our own hosts for `third-party-hosts`, the shape of an error for `api`. A test fails when a file in `guards/` names a Flisk host or repository outside a comment
(one exception: `pinned-actions` trusts GEL itself).

A house is chosen by the owner of the repository (`flisk-sh` gives `flisk`) or by `"house"` in `docs/gel.json`. GEL is public, so a house here is public
too: it holds no secret and names no private repository.

**A house of somebody else is data, never code.** It may say "this file must exist", "this text must (not) be in files like these", a value or a level. It is read from the
base branch, so a pull request can't loosen the rule it is judged by. This comes last, and only if somebody asks.

### 2. Each guard says what kind of project it is for

A closed list, one or more per guard. A new kind needs an ADR.

| Kind | GEL sees it by |
| --- | --- |
| `any` | always |
| `pull-request` | a pull request to compare with its base |
| `workflows` | a file in `.github/workflows` or `.github/actions`, or an `action.yml` |
| `js` | JavaScript or TypeScript source |
| `shell` | `.sh` or `.bash` files |
| `docker` | a Dockerfile |
| `package` | a `package.json` |
| `database` | a migrations folder |
| `api` | an OpenAPI file, or code that routes `/v1/` or `/api/` |
| `site` | a page, a stylesheet, `robots.txt` or `llms.txt` outside the tests, or code that sends a page |
| `worker` | a Wrangler config |
| `mcp` | an MCP server |
| `ai` | code that calls a model or names one |
| `plugin` | a `.claude-plugin/plugin.json` |
| `release` | a tag or a deploy workflow |
| `merge-queue` | a `merge_group` trigger |

`pull-request` next to another kind means both. A guard whose key is in `docs/gel.json` always applies, and an opt-in guard applies only then. How each kind is seen
is in [`lib/kinds.mjs`](../../lib/kinds.mjs). It can be wrong, so a finding always counts: only a pass can turn into "does not apply".

A result is then one of three: **pass**, **findings** or **does not apply**. The last is never counted as a pass. The table on a pull request shows findings first, then one line such as
"31 passed, 48 do not apply".

### 3. Guards become families, with checks inside

A **check** is what most guards are today: one thing looked for. A **guard** becomes a family of checks on one subject. Each check has a level of its own, so a new one
starts as `report` inside a guard that blocks. That keeps what ADR 0001 protects and takes away its reason for a new guard each time.

93 guards become **20 in Core with 82 checks** and **3 in the Flisk house with 11 checks**.

**Core**

| Guard | Kinds | Checks (the guards of today) |
| --- | --- | --- |
| `secrets` | any, js | `secret-scan`, `public-env-secrets` |
| `leftovers` | any | `conflict-markers`, `bidi-chars`, `debug-statements` |
| `repo-basics` | any, package | `repo-health`, `dependabot-config`, `dead-links`, `env-example-parity`, `security-txt-expiry`, `package-metadata` |
| `decisions` | pull-request | `adr-required` |
| `honest-pr` | pull-request | `done-without-green`, `checks-green`, `said-untested`, `stale-base` |
| `tests` | pull-request, js | `tests-with-change`, `change-verified`, `browser-tests-run`, `repeat-fix`, `risk-history`, `perf-budget` |
| `workflow-safety` | workflows | `pinned-actions`, `workflow-permissions`, `workflow-job-permissions`, `workflow-checkout-safety`, `workflow-pipe-to-shell`, `workflow-timeouts`, `curl-https-only` |
| `installs` | workflows, shell, package | `frozen-install`, `stale-lockfile`, `install-ignore-scripts`, `shell-install-scripts`, `workflow-global-install`, `redundant-npm-install` |
| `docker` | docker | `docker-hardening`, `docker-env-secret`, `docker-pip-binary` |
| `code-safety` | js, shell | `cleartext-url`, `insecure-random`, `hardcoded-ip`, `public-tmp-dir`, `os-command-path`, `log-injection`, `html-sanitization`, `js-regex-backtracking`, `sonar-patterns` |
| `code-traps` | js | `file-url-path`, `path-outside`, `unread-page`, `vite-client-types` |
| `migrations` | database, pull-request | `migrations-append-only` |
| `api` | api | `api-contract`, and the new checks in part 5 |
| `release` | release | `release-integrity`, `deploy-delivered` |
| `merge-queue` | merge-queue | `queue-merge-group-parity`, `queue-cost-budget`, `queue-main-duplicates`, `queue-required-satisfiable` |
| `site` | site | `seo-meta`, `site-files`, `legal-pages`, `html-a11y-basics`, `worker-site-hygiene`, `sri-integrity`, `third-party-hosts` |
| `landing-page` | site | `five-second-test`, `cta-label`, `input-in-viewport`, `click-map`, `grasp` |
| `worker` | worker | `wrangler-observability`, `worker-request-budget`, `crawl-trap`, `crawl-loop` |
| `agents` | site, api, mcp, plugin | `agent-readiness`, `agent-surface`, `mcp-server`, `directory-policy`, `gitattributes-eol` |
| `ai` | ai | `llm-surface`, `model-deprecation` |

**House: Flisk**

| Guard | Kinds | Checks (the guards of today) | Why it is ours |
| --- | --- | --- | --- |
| `flisk-delivery` | workflows, any | `shared-ci`, `shared-files` | They ask for files of flisk-sh |
| `flisk-site` | site, worker | `site-chrome`, `shared-legal-pages`, `privacy-page`, `next-cta` | Our header, our legal pages, a page written from our cookies, and our taste in buttons |
| `flisk-product` | any | `north-star`, `product-brief`, `ice-score`, `endowment`, `status-declared` | How this owner measures products |

Of the 82 Core checks, 19 fit every repository (`secret-scan`, `leftovers`, `repo-basics` without `package-metadata`, `decisions`, `honest-pr`, and `tests` without
`browser-tests-run`). The other 63 fit only some kinds of project; 14 of those read JavaScript or TypeScript code (`code-safety`, `code-traps`, `public-env-secrets`).

A name of today keeps working in `docs/gel.json`, in the CI inputs and in run records, as an alias of its check. This is needed: an unknown name in an input stops
the run. An alias goes when no repository names it any more.

The jobs that change our repositories (`lib/batch/`, `scripts/`, most workflows) are House as well. They can move later; nothing a stranger runs depends on them.

### 4. What keeps the list short

1. **Budget.** Core has at most 25 guards and 100 checks, a house at most 6 and 20. The `selftest` fails above that. At the limit, one goes out for one that comes in. Raising the limit takes an ADR.
2. **Way in.** A new check needs one of these, written on its card: the same mistake in **two repositories**, or one that leaks a key, opens access or loses data. A mistake seen once is fixed where
   it is, with a test there. "SonarCloud has a rule for it" is not a reason: SonarCloud already reports it. The reason is a fixer that removes findings we have.
3. **Trial.** It starts as `report`, and its fixer in two repositories ([ADR 0075](0075-a-new-rule-is-tried-in-two-repositories-first.md)).
4. **Way out.** Once a month a report lists, for each check, the repositories where it applied, its findings, and the findings marked as wrong. A check goes on the way out when for 90 days it
   **applied nowhere**, or **found nothing**, or when over 20% of its judged findings were wrong. The report proposes, a person merges. Checks for a leaked key, open access
   or lost data stay, however quiet they are.
5. **No line in each repository.** `docs/gel.json` holds only what differs from the default. A new check is `report` by default, also under `"mode": "block"`, so the pin bump no longer writes to that file.

### 5. How the API of a product looks

The conventions belong to the Platform API ADR, which is proposed at the same time in flisk-sh/platform. GEL only checks them, and that ADR wins where the two differ. All of these
**report**, and none blocks before the owner accepts that ADR. The Core check is generic; the value is in the Flisk house.

| Check | Convention | Core checks that | Flisk's value | How |
| --- | --- | --- | --- | --- |
| `api-spec` | 2 | an API has an OpenAPI file, and each operation has an id, a description and responses | 3.1, at `/openapi.json` | files; a live look that it is JSON and not a page |
| `api-version` | 1 | the paths of a new API carry a version | `/v1`; older paths such as `/api/search` stay | the OpenAPI file |
| `api-key` | 3 | no key travels in a URL | `Authorization: Bearer`; public read-only calls may need no key | `securitySchemes` in the OpenAPI file |
| `api-errors` | 4 | every error answer has the same shape | `{"error":{"code":"snake_case","message":"…"}}`, and 429 has `Retry-After` | the OpenAPI file |
| `api-shape` | 5 | names in a new API follow one style | camelCase, ISO 8601 in UTC, lists as `{"items":[],"next":null}` | the OpenAPI file, new APIs only |
| `api-contract` (exists) | 6 | an existing client keeps working | a breaking change goes to `/v2` | the OpenAPI file against its base |
| `api-sunset` | 6 | an operation marked `deprecated` documents its end | `Deprecation` and `Sunset`, 90 days ahead | the OpenAPI file |
| `api-routes` | 8 | the routes in the code and in the OpenAPI file are the same | a test in the repository does it | GEL looks for that test |

**What GEL can't see.** That a key is shown once and stored as a hash, that its prefix names the product (both in 3), and that the MCP server uses the same code and limits (7) is for a review.
That `llms.txt` links the API (also 7) stays with `agents`. An OpenAPI file can
also be wrong about the code; only the test of `api-routes` finds that.

**Two checks overlap today.** `agent-surface` already asks for an OpenAPI file and for errors with a `code` and a `hint`. Its API part moves into `api`. The convention has no `hint`, so
an API that follows it would be reported. Recommended: `hint` is allowed and not asked for.

With these seven new checks Core has 89 of its 100.

### 6. What comes from connectors

| In flisk-sh/connectors | Here |
| --- | --- |
| Adding a connector is one file, `connectors/<name>.json` | Adding a check is one folder with a card, `check.json`: name, set, kinds, what it catches, why it exists, its fixer. README, `docs/guards.md` and the site are written from the cards (`node scripts/cards.mjs --write`) |
| `kind` is a closed list, and a new one needs an ADR ([0002](https://github.com/flisk-sh/connectors/blob/main/docs/adr/0002-connector-kinds.md)) | The kinds in part 2 |
| The SVC side is Flisk's, the user side is a person's | Core is GEL's, House is an organisation's |
| Three gateway tools, however many connectors exist ([0003](https://github.com/flisk-sh/connectors/blob/main/docs/adr/0003-small-gateway-surface.md)) | A pull request shows findings and one summary line, however many checks exist |
| `useWhen` and `notFor` on an action | The kinds, and `notFor` on the card for known false alarms |
| "NOT RUN is never counted as green" in the gates | "Does not apply" is never counted as a pass |
| A status for each connector, from a real run | Each check is on trial, live or on its way out, from real findings |
| A README table kept by hand | Not taken over: that is how "33 checks" came to stand next to 93 |

### The order

One pull request each. Every step is of use without the next one. Impact × confidence × ease, each 1 to 10.

| Step | Phase | I | C | E | ICE | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| 1. Kinds and "does not apply" | P0 | 8 | 9 | 7 | 504 | [the guards return only `pass` and `findings`](../../lib/guards.mjs) |
| 2. Budget and way in, checked by `selftest` | P0 | 8 | 8 | 7 | 448 | [no limit in the steps today](../adding.md) |
| 3. A card for each check, documents written from it | P0 | 7 | 8 | 6 | 336 | [eight steps by hand](../adding.md) |
| 4. Core and House, with our names out of Core | P1 | 8 | 8 | 5 | 320 | [`flisk.si` in a generic guard](../../guards/third-party-hosts/index.mjs) |
| 5. The API checks, as `report` | P1 | 8 | 6 | 5 | 240 | needs the Platform API ADR accepted first |
| 6. Families, with today's names as aliases | P1 | 7 | 7 | 4 | 196 | [levels are per guard](../../lib/config.mjs) |
| 7. The monthly report of what may go | P2 | 7 | 6 | 4 | 168 | needs step 1 and 90 days of records |
| 8. A house for somebody else | P2 | 4 | 3 | 3 | 36 | nobody asked yet |

## Choices

Each can be changed later.

| Choice | Taken | Instead |
| --- | --- | --- |
| The names | **Core** and **House** | Public and Custom: plain, but our house is public too, so "public" would mean two things |
| Where the Flisk house lives | In this repository, `house/flisk/` | A repository of its own: cleaner for strangers, and a second pin to move in every repository |
| `legal-pages` for strangers | Reports in Core, blocks in the Flisk house | Blocks for everyone, as today. The change loosens a default that strangers may rely on, so it needs a line in the release |
| The limits | 100 checks in Core, 20 in a house | 82 and 11, today's count: nothing comes in before something goes |
| `hint` in an API error | Allowed, not asked for | Required, as `agent-surface` asks today |

## Alternatives

- **Only sort the list into two sections of the README.** It costs an hour, and strangers still get our rules, a guard with nothing to do still says `pass`, and the list grows as before.
- **Two repositories, GEL and Flisk's rules.** See the choices. The split into folders comes first either way, and moving a folder out later is easy.
- **Take out the 20 guards that mirror a scanner.** SonarCloud finds the same things. But the fixers read these guards: the one for `docker-hardening` alone had 33 pull requests
  merged in 30 days ([fix report](https://github.com/flisk-sh/gel/blob/fix-report/fix-report.md)). They become checks inside a few guards instead.
- **A stop on new guards.** Simple, but an incident that needs one would wait, or the stop would be ignored.
- **Let a house bring its own code.** More can be checked, but GEL would run code from the repository it judges.

## Consequences

- A person reads 23 names, not 93, and sees only those that fit the project.
- Step 6 replaces the rule of ADR 0001 that a stricter check is a new guard. That ADR stays in force until then.
- Until step 1 has run for 90 days nobody can say which checks are of no use, so nothing is removed before that.
- Moving a guard into a family touches its cases, its fixer, `scores.json` and Cilytics, which shows guards by name. The aliases have to work there too.
- The budget can keep a good check out. That is the point: then a weaker one goes.
