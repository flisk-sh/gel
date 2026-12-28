# Why pull requests get stuck

CI runs of the last 14 days and the open conflicts, in public repositories. Written 2026-12-28T16:59:33.082Z by `scripts/pr-causes.mjs`.

## flisk-sh/flisk-cli

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| 🧰 Repo script checks > Shell, static and Node script checks | 20 | 24 | 22 | 14 |
| gel / GEL guards > Run guards | 18 | 20 | 20 | 1 |
| 📦 Pack CLI and published package smoke test > Check committed cli/dist is up to date | 18 | 18 | 13 | 0 |
| ⚡ Quick checks > DCO sign-off | 5 | 5 | 4 | 0 |
| 🧪 Test > Run TypeScript unit tests with coverage | 5 | 5 | 5 | 403 |
| 🧪 Test > Run the unit tests this queue entry affects | 5 | 6 | 5 | 333 |
| 🛡️ Lint, typecheck, fuzz and schema > Run bun run lint | 4 | 4 | 2 | 2 |
| 📦 Pack CLI and published package smoke test > Check the npm package contents | 3 | 3 | 3 | 0 |
| 🛡️ Lint, typecheck, fuzz and schema > Autofix lint and cli/dist | 3 | 3 | 0 | 12 |
| 🛡️ Lint, typecheck, fuzz and schema > Check test helpers are not duplicated | 2 | 2 | 1 | 0 |
| ⚡ Quick checks > Changelog entry is a file of its own | 1 | 1 | 1 | 0 |
| ⚡ Quick checks > Run bash tests/e2e/static/skills-and-docs.sh | 1 | 1 | 0 | 1 |

**Fix at the source:**

- `🧰 Repo script checks > Shell, static and Node script checks` failed in 20 pull requests (24 runs, alone in 22) and takes 14 s. Run it before the push.
- `📦 Pack CLI and published package smoke test > Check committed cli/dist is up to date` failed in 18 pull requests (18 runs, alone in 13) and takes 0 s. Run it before the push.
- `⚡ Quick checks > DCO sign-off` failed in 5 pull requests (5 runs, alone in 4) and takes 0 s. Run it before the push.
- `🛡️ Lint, typecheck, fuzz and schema > Run bun run lint` failed in 4 pull requests (4 runs, alone in 2) and takes 2 s. Run it before the push.
- `📦 Pack CLI and published package smoke test > Check the npm package contents` failed in 3 pull requests (3 runs, alone in 3) and takes 0 s. Run it before the push.
- `🛡️ Lint, typecheck, fuzz and schema > Autofix lint and cli/dist` failed in 3 pull requests (3 runs, alone in 0) and takes 12 s. Run it before the push.

## flisk-sh/pages

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| Web > Run bun run lint | 7 | 11 | 11 | 0 |
| Browser E2E > Run bun install --frozen-lockfile | 5 | 6 | 0 | 0 |
| Web > Run bun install --frozen-lockfile | 5 | 6 | 0 | 0 |
| Browser E2E > Run bun test ./e2e/share.e2e.ts | 4 | 7 | 7 | 0 |
| gel / GEL guards > Run guards | 2 | 4 | 4 | 0 |
| Web > All tests (root, web, publish worker, MCP worker, CLI) | 1 | 2 | 2 | 14 |

**Fix at the source:**

- `Web > Run bun run lint` failed in 7 pull requests (11 runs, alone in 11) and takes 0 s. Run it before the push.
- `Browser E2E > Run bun install --frozen-lockfile` failed in 5 pull requests (6 runs, alone in 0) and takes 0 s. Run it before the push.
- `Web > Run bun install --frozen-lockfile` failed in 5 pull requests (6 runs, alone in 0) and takes 0 s. Run it before the push.
- `Browser E2E > Run bun test ./e2e/share.e2e.ts` failed in 4 pull requests (7 runs, alone in 7) and takes 0 s. Run it before the push.

## flisk-sh/flisk-tools

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| Web > Run bun test | 6 | 6 | 6 | 1 |
| Web > Run bun install --ignore-scripts --frozen-lockfile | 3 | 3 | 0 | 0 |
| Worker bundle > Run bun install --ignore-scripts --frozen-lockfile | 3 | 3 | 0 | 1 |
| Web > Run bun run lint | 2 | 2 | 2 | 0 |
| Check listings > Only listings, named after the author | 1 | 2 | 2 | 0 |
| Web > Run bun install --frozen-lockfile | 1 | 2 | 0 | 0 |
| Web > Run bun run typecheck | 1 | 1 | 1 | 1 |
| Worker bundle > Run bun install --frozen-lockfile | 1 | 2 | 0 | 1 |

**Fix at the source:**

- `Web > Run bun test` failed in 6 pull requests (6 runs, alone in 6) and takes 1 s. Run it before the push.
- `Web > Run bun install --ignore-scripts --frozen-lockfile` failed in 3 pull requests (3 runs, alone in 0) and takes 0 s. Run it before the push.
- `Worker bundle > Run bun install --ignore-scripts --frozen-lockfile` failed in 3 pull requests (3 runs, alone in 0) and takes 1 s. Run it before the push.

## flisk-sh/run-my-agents

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| Check > Run bun run check | 5 | 7 | 0 | 1 |
| Mac app compiles > Compiled board makes an order worktree on macOS | 3 | 3 | 0 | 0 |
| Web > Run bun install --frozen-lockfile --ignore-scripts | 3 | 3 | 0 | 1 |
| Web > Run bun run lint | 2 | 2 | 0 | 0 |
| Web > Run bun test | 2 | 4 | 0 | 0 |
| Board > Kitchen agent (Flisk agent resource) | 1 | 1 | 0 | 0 |
| Board > Run bun test | 1 | 3 | 0 | 5 |

**Fix at the source:**

- `Check > Run bun run check` failed in 5 pull requests (7 runs, alone in 0) and takes 1 s. Run it before the push.
- `Mac app compiles > Compiled board makes an order worktree on macOS` failed in 3 pull requests (3 runs, alone in 0) and takes 0 s. Run it before the push.
- `Web > Run bun install --frozen-lockfile --ignore-scripts` failed in 3 pull requests (3 runs, alone in 0) and takes 1 s. Run it before the push.

## flisk-sh/chat

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| gel / GEL guards > Run guards | 32 | 44 | 44 | 1 |
| test > Unit tests (the bigger-app test starts the generated services with node) | 22 | 25 | 24 | 54 |
| safari > Two iPhones, one after the other | 7 | 17 | 17 | 854 |
| check > The service token file matches flisk-sh/connectors | 3 | 3 | 2 | 0 |
| check > Every corner radius is the sharp token | 1 | 3 | 3 | 0 |
| test > Audit generated pages at mobile width | 1 | 1 | 1 | 1 |
| test > Check interfaces in answers in Chromium (docs/adr/0004) | 1 | 1 | 1 | 80 |

**Fix at the source:**

- `test > Unit tests (the bigger-app test starts the generated services with node)` failed in 22 pull requests (25 runs, alone in 24) and takes 54 s. Run it before the push.
- `check > The service token file matches flisk-sh/connectors` failed in 3 pull requests (3 runs, alone in 2) and takes 0 s. Run it before the push.

## flisk-sh/fleet

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| gel / GEL guards > Run guards | 23 | 33 | 33 | 0 |
| Test > Run bun test | 5 | 10 | 9 | 10 |
| Test > The service JWT file matches flisk-sh/connectors | 3 | 3 | 3 | 0 |
| Worker bundle > Bundle the Worker as deploy would | 2 | 2 | 1 | 14 |
| Test > The service token file matches flisk-sh/connectors | 1 | 1 | 1 | 1 |

**Fix at the source:**

- `Test > Run bun test` failed in 5 pull requests (10 runs, alone in 9) and takes 10 s. Run it before the push.
- `Test > The service JWT file matches flisk-sh/connectors` failed in 3 pull requests (3 runs, alone in 3) and takes 0 s. Run it before the push.

## flisk-sh/flisk-restaurant-example

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| 🍽️ Flisk end-to-end smoke test > Install example dependencies | 4 | 4 | 4 | 0 |
| 🍽️ Flisk end-to-end smoke test > Start the example and verify real app routes | 4 | 5 | 5 | 21 |

**Fix at the source:**

- `🍽️ Flisk end-to-end smoke test > Install example dependencies` failed in 4 pull requests (4 runs, alone in 4) and takes 0 s. Run it before the push.
- `🍽️ Flisk end-to-end smoke test > Start the example and verify real app routes` failed in 4 pull requests (5 runs, alone in 5) and takes 21 s. Run it before the push.

## flisk-sh/gel

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| gel / GEL guards > Run guards | 51 | 75 | 75 | 1 |
| selftest > Run node --test tests/*.test.mjs | 11 | 16 | 16 | 57 |
| selftest > Run node bin/gel.mjs run | 5 | 7 | 7 | 1 |
| selftest > Run node bin/gel.mjs selftest | 2 | 2 | 2 | 0 |

**Fix at the source:**

- `selftest > Run node --test tests/*.test.mjs` failed in 11 pull requests (16 runs, alone in 16) and takes 57 s. Run it before the push.
- `selftest > Run node bin/gel.mjs run` failed in 5 pull requests (7 runs, alone in 7) and takes 1 s. Run it before the push.

## flisk-sh/pin-check

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| action > Run ./ | 4 | 4 | 4 | 9 |
| fix / GEL fix > Fix and push | 3 | 6 | 6 | 0 |
| check > Run bun test | 1 | 1 | 1 | 1 |

**Fix at the source:**

- `action > Run ./` failed in 4 pull requests (4 runs, alone in 4) and takes 9 s. Run it before the push.
- `fix / GEL fix > Fix and push` failed in 3 pull requests (6 runs, alone in 6) and takes 0 s. Run it before the push.

## flisk-sh/account

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| test > Test | 3 | 8 | 8 | 0 |

**Fix at the source:**

- `test > Test` failed in 3 pull requests (8 runs, alone in 8) and takes 0 s. Run it before the push.

## flisk-sh/analytics

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| fix / GEL fix > Fix and push | 12 | 19 | 19 | 1 |
| gel / GEL guards > Run guards | 9 | 9 | 9 | 0 |
| Matches flisk-sh/connectors > Run bun scripts/sync-service-jwt.mjs --check | 1 | 1 | 1 | 0 |
| build-test / Build and test > Run package scripts | 1 | 5 | 5 | 0 |

**Fix at the source:**

- `fix / GEL fix > Fix and push` failed in 12 pull requests (19 runs, alone in 19) and takes 1 s. Run it before the push.

## flisk-sh/code

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| lint > Run git diff --exit-code -- app/web | 16 | 20 | 16 | 0 |
| test > Run bun test | 12 | 12 | 11 | 89 |
| gel / GEL guards > Run guards | 6 | 11 | 8 | 1 |
| lint > Run node scripts/check-budget.mjs --base origin/main | 2 | 2 | 2 | 1 |
| CI passed > Every job passed, or was skipped on purpose | 1 | 1 | 1 | 1 |
| mac > Run version=$(bun -p 'require("./package.json").version') | 1 | 1 | 1 | 71 |

**Fix at the source:**

- `lint > Run git diff --exit-code -- app/web` failed in 16 pull requests (20 runs, alone in 16) and takes 0 s. Run it before the push.

## flisk-sh/eol-check

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| fix / GEL fix > Fix and push | 3 | 8 | 8 | 1 |
| check > Run bun test | 1 | 1 | 1 | 0 |

**Fix at the source:**

- `fix / GEL fix > Fix and push` failed in 3 pull requests (8 runs, alone in 8) and takes 1 s. Run it before the push.

## flisk-sh/flisk-ecommerce-example

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| storefront-build > Run bun run build | 7 | 10 | 10 | 2 |

**Fix at the source:**

- `storefront-build > Run bun run build` failed in 7 pull requests (10 runs, alone in 10) and takes 2 s. Run it before the push.

## flisk-sh/flisk-inference

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| gel / GEL guards > Run guards | 14 | 18 | 18 | 0 |
| Web > Run bun test | 4 | 4 | 4 | 7 |
| Web > Run bun run typecheck | 2 | 2 | 2 | 0 |
| Web > The shared service-token file is the one in flisk-sh/connectors | 2 | 2 | 2 | 0 |

**Fix at the source:**

- `Web > Run bun test` failed in 4 pull requests (4 runs, alone in 4) and takes 7 s. Run it before the push.

## flisk-sh/flisk-marketplaces

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| readme-links > Run node scripts/check-readme-links.mjs | 3 | 5 | 5 | 1 |
| gel / GEL guards > Run guards | 1 | 1 | 1 | 1 |

**Fix at the source:**

- `readme-links > Run node scripts/check-readme-links.mjs` failed in 3 pull requests (5 runs, alone in 5) and takes 1 s. Run it before the push.

## flisk-sh/founder

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| check > Test | 3 | 5 | 5 | 0 |
| gel / GEL guards > Run guards | 2 | 2 | 2 | 0 |

**Fix at the source:**

- `check > Test` failed in 3 pull requests (5 runs, alone in 5) and takes 0 s. Run it before the push.

## flisk-sh/grow

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| gel / GEL guards > Run guards | 5 | 11 | 11 | 1 |
| test > Run bun test | 4 | 6 | 6 | 1 |

**Fix at the source:**

- `test > Run bun test` failed in 4 pull requests (6 runs, alone in 6) and takes 1 s. Run it before the push.

## flisk-sh/learn

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| gel / GEL guards > Run guards | 33 | 47 | 47 | 0 |
| labs > Test them | 8 | 11 | 11 | 554 |
| build-test / Build and test > Run package scripts | 4 | 4 | 4 | 0 |
| service-jwt > The service token file matches flisk-sh/connectors | 2 | 2 | 2 | 0 |
| browser > Run bun run e2e | 1 | 1 | 1 | 184 |

**Fix at the source:**

- `build-test / Build and test > Run package scripts` failed in 4 pull requests (4 runs, alone in 4) and takes 0 s. Run it before the push.

## flisk-sh/mail-score

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| fix / GEL fix > Fix and push | 3 | 5 | 5 | 1 |
| check > Run bun test | 1 | 1 | 1 | 0 |

**Fix at the source:**

- `fix / GEL fix > Fix and push` failed in 3 pull requests (5 runs, alone in 5) and takes 1 s. Run it before the push.

## flisk-sh/partners

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| partner-path > Run npm test | 3 | 3 | 3 | 20 |

**Fix at the source:**

- `partner-path > Run npm test` failed in 3 pull requests (3 runs, alone in 3) and takes 20 s. Run it before the push.

## flisk-sh/ship

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| test > Test | 4 | 5 | 5 | 18 |
| test > The service token file matches flisk-sh/connectors | 1 | 1 | 1 | 0 |

**Fix at the source:**

- `test > Test` failed in 4 pull requests (5 runs, alone in 5) and takes 18 s. Run it before the push.

## flisk-sh/website

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| build > Run every check | 9 | 11 | 11 | 2 |
| gel / GEL guards > Run guards | 8 | 8 | 8 | 0 |

**Fix at the source:**

- `build > Run every check` failed in 9 pull requests (11 runs, alone in 11) and takes 2 s. Run it before the push.

## flisk-sh/awesome-flisk-framework

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| check > Run lycheeverse/lychee-action@e7477775783ea5526144ba13e8db5eec57747ce8 | 2 | 2 | 2 | 17 |
| gel / GEL guards > Run guards | 2 | 2 | 2 | 0 |

## flisk-sh/awesome-mcp-servers

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| gel / GEL guards > Run guards | 6 | 7 | 7 | 0 |

## flisk-sh/badges

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| gel / GEL guards > Run guards | 6 | 6 | 6 | 0 |
| test > Run node --test | 1 | 1 | 1 | 0 |

## flisk-sh/bot

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| gel / GEL guards > Run guards | 5 | 5 | 5 | 0 |
| test > Run bun run typecheck | 2 | 2 | 2 | 1 |
| test > Run bun test | 1 | 1 | 1 | 2 |
| test > The service token file matches flisk-sh/connectors | 1 | 1 | 1 | 0 |

## flisk-sh/brain

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| gel > Run flisk-sh/gel@2ee4bd2ffbc22fdaf5cdb5b5c3c04871ce9402f6 | 1 | 1 | 1 | 5 |
| gel > Run privacy filter tests | 1 | 1 | 1 | 0 |

## flisk-sh/browser

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| mac > Run bun test --timeout 30000 | 1 | 1 | 1 | 26 |

## flisk-sh/business

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| gel / GEL guards > Run guards | 6 | 9 | 9 | 0 |
| build-test / Build and test > Run package scripts | 1 | 4 | 4 | 6 |

## flisk-sh/cilytics

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| test > Run node --test scripts/*.test.mjs | 2 | 2 | 2 | 0 |

## flisk-sh/citable

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| CLI package > Run bun run lint | 1 | 2 | 2 | 0 |
| Web > Run bun run lint | 1 | 1 | 1 | 0 |
| Web > Run bun test | 1 | 1 | 1 | 1 |

## flisk-sh/connectors

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| check > Run node --test validate.test.mjs | 1 | 1 | 1 | 0 |
| test > Run cd worker && bun install --frozen-lockfile --ignore-scripts && bun run test | 1 | 2 | 2 | 46 |

## flisk-sh/control

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| Browsers and windows > Chrome | 2 | 4 | 2 | 60 |
| Browsers and windows > Own windows | 2 | 5 | 3 | 60 |
| Browsers and windows > Safari | 1 | 1 | 0 | 46 |

## flisk-sh/create-microservices

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| Test > Run npm test | 1 | 1 | 1 | 3 |

## flisk-sh/flisk-demo-animation

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| gel / GEL guards > Run guards | 1 | 1 | 1 | 0 |

## flisk-sh/flisk-docker-compose-example

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| 🐳 Docker Compose project setup E2E > Build the Flisk container | 1 | 1 | 1 | 13 |

## flisk-sh/flisk-emoji

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| readme > Check every icon is published in README.md | 1 | 1 | 1 | 0 |

## flisk-sh/flisk-erp-system

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| 🏭 Flisk end-to-end smoke test > Start the example and verify real app routes | 1 | 1 | 1 | 143 |

## flisk-sh/flisk-export

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| test > Run bun run lint | 1 | 1 | 1 | 1 |

## flisk-sh/flisk-import

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| test > Run npm run lint | 2 | 4 | 4 | 0 |

## flisk-sh/flisk-model

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| gel / GEL guards > Run guards | 1 | 1 | 1 | 0 |

## flisk-sh/flisk-service-definitions

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| changed-apps > Validate apps touched by this change | 1 | 1 | 1 | 0 |

## flisk-sh/flisk-sh.github.io

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| gel / GEL guards > Run guards | 1 | 1 | 1 | 0 |

## flisk-sh/flisk-stack

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| test > Run bun run typecheck | 2 | 7 | 7 | 2 |

## flisk-sh/flisk-task-starter

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| dependency-review / Dependency review > Run actions/dependency-review-action@a1d282b36b6f3519aa1f3fc636f609c47dddb294 | 1 | 1 | 1 | 2 |

## flisk-sh/flisk-template-adonisjs

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| gel / GEL guards > Run guards | 3 | 4 | 4 | 0 |
| e2e (flisk up) > Check out the e2e script | 1 | 1 | 1 | 21 |
| e2e / e2e (flisk up) > Run the template through flisk up | 1 | 1 | 1 | 313 |
| verify > Install, build and test the app | 1 | 1 | 1 | 1 |

## flisk-sh/flisk-template-analog

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| gel / GEL guards > Run guards | 1 | 1 | 1 | 1 |

## flisk-sh/flisk-template-bati

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| gel / GEL guards > Run guards | 1 | 1 | 1 | 0 |

## flisk-sh/flisk-template-launch

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| Web > Run bun install --frozen-lockfile | 1 | 1 | 1 | 1 |
| Web > Run bun install --frozen-lockfile --ignore-scripts | 1 | 1 | 1 | 0 |
| Web > Run bun install --ignore-scripts --frozen-lockfile | 1 | 1 | 1 | 0 |
| Web > Run bun run lint | 1 | 1 | 1 | 0 |

## flisk-sh/flisk-template-next-app

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| gel / GEL guards > Run guards | 3 | 4 | 4 | 0 |
| verify > Install, build and test the app | 1 | 2 | 2 | 8 |

## flisk-sh/flisk-template-portal

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| Web > Run bun run typecheck | 1 | 1 | 1 | 2 |

## flisk-sh/flisk-template-vue

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| gel / GEL guards > Run guards | 2 | 3 | 3 | 0 |
| e2e / e2e (flisk up) > Run the template through flisk up | 1 | 2 | 2 | 312 |
| verify > Install, build and test the app | 1 | 2 | 2 | 4 |

## flisk-sh/flisk-themes

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| check > Run flisk-sh/pages@c1fd27b9ab0c82f42e70dfe1e1b8ad811933b127 | 1 | 1 | 1 | 5 |

## flisk-sh/flisk-thor-storefront

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| check > Run bun run --cwd services/store/storefront-web codegen | 1 | 4 | 4 | 1 |

## flisk-sh/flisk.si

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| live > Test the bar and footer on seven sites | 6 | 7 | 7 | 107 |
| check > Check the built nl, de and hi pages (lang, hreflang, canonical, sitemap) | 2 | 3 | 3 | 0 |
| live > Test the bar and footer on eleven sites | 2 | 2 | 2 | 156 |

## flisk-sh/fliskos

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| gel / GEL guards > Run guards | 1 | 1 | 1 | 0 |

## flisk-sh/gardener

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| Check > Run bun test | 1 | 1 | 1 | 0 |

## flisk-sh/helpdock

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| gel / GEL guards > Run guards | 6 | 6 | 6 | 0 |

## flisk-sh/host

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| gel / GEL guards > Run guards | 9 | 15 | 15 | 1 |
| build-test / Build and test > Run package scripts | 1 | 3 | 3 | 0 |

## flisk-sh/jobs

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| gel / GEL guards > Run guards | 1 | 1 | 1 | 0 |
| test > Run bun test | 1 | 2 | 2 | 0 |

## flisk-sh/library

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| Test > Run bun test | 2 | 2 | 2 | 0 |

## flisk-sh/link-preview

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| fix / GEL fix > Fix and push | 2 | 4 | 4 | 1 |
| check > Run bun test | 1 | 1 | 1 | 0 |
| fix / GEL fix > Run actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 | 1 | 1 | 1 | 2 |

## flisk-sh/maps

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| Test > Run bun test | 1 | 3 | 2 | 0 |
| Worker bundle > Bundle the Worker as deploy would | 1 | 1 | 0 | 2 |

## flisk-sh/md2html

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| Test > Run bun x vitest run | 1 | 1 | 1 | 1 |

## flisk-sh/platform

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| gel / GEL guards > Run guards | 14 | 18 | 18 | 0 |
| build-test / Build and test > Run package scripts | 1 | 2 | 2 | 6 |

## flisk-sh/portal-template

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| gel / GEL guards > Run guards | 7 | 9 | 9 | 0 |
| build-test / Build and test > Run package scripts | 2 | 3 | 3 | 6 |
| look (business) > Open the menu with the new kit | 1 | 1 | 0 | 41 |
| look (grow) > Open the menu with the new kit | 1 | 1 | 0 | 23 |
| look (partners) > Open the menu with the new kit | 1 | 1 | 0 | 30 |
| look (platform) > Open the menu with the new kit | 1 | 1 | 0 | 40 |
| look (search) > Open the menu with the new kit | 1 | 1 | 0 | 25 |
| look (ship) > Open the menu with the new kit | 1 | 1 | 0 | 28 |
| look (trends) > Open the menu with the new kit | 1 | 1 | 0 | 25 |

## flisk-sh/ranker

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| test > Run bun test | 2 | 2 | 2 | 0 |

## flisk-sh/readme-diagram

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| Tests > Run npm test | 1 | 1 | 1 | 1 |

## flisk-sh/readme-score

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| README commands > Install and start (README quickstart) | 2 | 2 | 0 | 0 |
| README commands > Show the server log | 2 | 2 | 0 | 0 |
| CLI > Run bun install --frozen-lockfile --ignore-scripts | 1 | 1 | 0 | 1 |
| Web > Run bun install --frozen-lockfile | 1 | 1 | 0 | 1 |
| Worker bundle > Run bun install --frozen-lockfile | 1 | 1 | 0 | 1 |

## flisk-sh/real-package

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| fix / GEL fix > Fix and push | 2 | 4 | 4 | 0 |
| fix / GEL fix > Run actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 | 2 | 2 | 2 | 1 |
| check > Run bun test | 1 | 1 | 1 | 0 |

## flisk-sh/releases

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| Docs and workflow tests > Run node --test tests/*.test.mjs | 1 | 1 | 1 | 0 |

## flisk-sh/sdd

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| gel / GEL guards > Run guards | 2 | 4 | 4 | 0 |
| validate > Validate plugin (name / version / description + skill & agent frontmatter) | 1 | 3 | 3 | 1 |

## flisk-sh/search

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| Test > Run bun test | 1 | 2 | 2 | 1 |

## flisk-sh/secrets

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| rotator > Run node --test rotator/*.test.mjs | 1 | 1 | 1 | 1 |
| rotator > Run node --test rotator/*.test.mjs tools/*.test.mjs | 1 | 1 | 1 | 2 |

## flisk-sh/studio

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| gel / GEL guards > Run guards | 11 | 17 | 17 | 0 |
| test > Run ./node_modules/.bin/playwright test | 2 | 5 | 5 | 161 |

## flisk-sh/traces

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| gel / GEL guards > Run guards | 1 | 1 | 1 | 0 |

## flisk-sh/translate

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| Test > Run bun test | 1 | 2 | 1 | 0 |
| Worker bundle > Bundle the Worker as deploy would | 1 | 1 | 0 | 3 |

## flisk-sh/trends

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| gel / GEL guards > Run guards | 8 | 9 | 9 | 0 |
| build-test / Build and test > Run package scripts | 1 | 1 | 1 | 7 |

## flisk-sh/videos

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| Test > Run bun test | 2 | 4 | 3 | 0 |
| Worker bundle > Bundle the Worker as deploy would | 1 | 1 | 0 | 3 |

## flisk-sh/voto

| Failing step | PRs | Runs | Alone | Seconds |
|---|---|---|---|---|
| check > Run bun test | 1 | 1 | 1 | 12 |

Not complete: flisk-sh/chat: the newest 100 of 108 failed runs; flisk-sh/flisk-cli: the newest 100 of 336 failed runs; flisk-sh/flisk-saas-starter: HTTP 503: No server is currently available to service your request. Sorry about that. Please try resubmitting your request and contact us if the problem persists. (https://api.github.com/graphql); flisk-sh/gel: the newest 100 of 209 failed runs.
