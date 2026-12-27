import { test } from "node:test";
import assert from "node:assert/strict";
import { parseYaml } from "../lib/yaml-lite.mjs";
import { run as sharedCi } from "../house/flisk/shared-ci/index.mjs";
import { databaseReason, deploysAlready, migration, skipReason, workflow, OFF } from "../lib/deploy-workflow.mjs";

const d1 = `[[d1_databases]]\nbinding = "DB"\ndatabase_name = "x"\ndatabase_id = "y"\n`;
const good = { paths: ["src/index.js", "test/a.test.js"], pkg: null, outsiders: [], url: "https://a.flisk.si", wrangler: 'name = "a"\n', schema: null };

test("a plain Worker with tests gets the deploy", () => {
  assert.equal(skipReason(good), null);
  assert.equal(skipReason({ ...good, pkg: { scripts: { test: "bun test" } }, wrangler: d1, schema: "-- tables\nCREATE TABLE IF NOT EXISTS a (id);\nCREATE INDEX IF NOT EXISTS i ON a (id);\n" }), null);
});

test("each unclear case is left alone, with its reason", () => {
  const why = (change) => skipReason({ ...good, ...change });
  assert.match(why({ paths: [...good.paths, OFF] }), /opted out/);
  assert.match(why({ url: null }), /custom domain/);
  assert.match(why({ paths: ["src/index.js"] }), /no tests/);
  assert.match(why({ pkg: { scripts: { test: "vitest run" } } }), /not bun test/);
  assert.match(why({ pkg: { dependencies: { hono: "4" } } }), /packages/);
  assert.match(why({ outsiders: ["someone"] }), /^1 people/);
  assert.doesNotMatch(why({ outsiders: ["someone"] }), /someone/);
});

test("a database is only touched when running the files again cannot hurt", () => {
  const why = (change) => databaseReason({ wrangler: d1, schema: "CREATE TABLE IF NOT EXISTS a (id);", migrations: false, ...change });
  assert.equal(why({}), null);
  assert.match(why({ migrations: true }), /migrations/);
  assert.match(why({ schema: null }), /no schema\.sql/);
  assert.match(why({ schema: "DROP TABLE a;" }), /not safe/);
  assert.match(why({ schema: "CREATE TABLE IF NOT EXISTS a (id);\nINSERT INTO a VALUES (1);" }), /not safe/);
  assert.match(why({ wrangler: d1.replace('"DB"', '"DATA"') }), /binding DB/);
  assert.match(why({ wrangler: d1 + d1.replace('"DB"', '"OTHER"') }), /binding DB/);
});

test("a workflow that already deploys counts, a dry run or a comment does not", () => {
  assert.ok(deploysAlready(["run: npx --yes wrangler@4 deploy"]));
  assert.ok(deploysAlready(["uses: flisk-sh/.github/.github/workflows/deploy-worker.yml@main"]));
  assert.ok(deploysAlready(["CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}"]));
  assert.ok(!deploysAlready(["run: bunx wrangler@4 deploy --dry-run --outdir dist"]));
  assert.ok(!deploysAlready(["# run wrangler deploy by hand\nrun: bun test"]));
});

test("the workflow it writes deploys, and already runs on a new token", () => {
  const text = workflow("https://a.flisk.si");
  assert.ok(deploysAlready([text]));
  assert.ok(text.includes("url: https://a.flisk.si"));
  assert.ok(text.includes("types: [deploy-token-rotated]"));
  assert.ok(text.includes("CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}"));
  assert.ok(!text.includes("pull_request"));
});

const own = (steps, job = "") => `name: Deploy
on:
  push:
    branches: [main]
  repository_dispatch:
    types: [deploy-token-rotated]
permissions:
  contents: read
jobs:
  deploy:
    if: github.event_name != 'pull_request'
    runs-on: ubuntu-latest
    env:
      CLOUDFLARE_API_TOKEN: \${{ secrets.CLOUDFLARE_API_TOKEN }}
${job}    steps:
${steps}`;
const SAFE = `      - uses: flisk-sh/.github/actions/safe-deploy@main
        with:
          url: https://a.flisk.si
          deploy: bunx wrangler@4 deploy
`;
const BASE = `      - run: |
          [ -n "$CLOUDFLARE_API_TOKEN" ] || { echo "::error::no token"; exit 1; }
      - uses: actions/checkout@v7
        with:
          ref: \${{ github.sha }}
      - uses: oven-sh/setup-bun@v2
        with:
          bun-version: 1.4.5
      - run: bun install --frozen-lockfile
      - run: bun test
`;

test("a Worker deployed by its own steps becomes a call to the shared deploy", async () => {
  const m = migration(own(BASE + SAFE), parseYaml);
  assert.equal(m.reason, undefined);
  assert.equal(m.url, "https://a.flisk.si");
  assert.match(m.text, /uses: flisk-sh\/\.github\/\.github\/workflows\/deploy-worker\.yml@main/);
  assert.match(m.text, /bun_version: "1\.4\.5"/);
  assert.match(m.text, /database: false/);
  assert.match(m.text, /if: "github\.event_name != 'pull_request'"/);
  assert.match(m.text, /types: \[deploy-token-rotated\]/);
  // No step of its own is left, so the guard that asked for this is satisfied, and it is not migrated twice.
  const r = await sharedCi({ files: [".github/workflows/deploy.yml"], read: async () => m.text, ctx: { repo: "flisk-sh/a" } });
  assert.equal(r.pass, true);
  assert.equal(migration(m.text, parseYaml), null);
});

test("what the repository builds before the deploy moves to the build input", () => {
  const m = migration(own(BASE + "      - run: bun run build\n" + SAFE), parseYaml);
  assert.match(m.text, /build: \|\n {8}bun run build\n/);
});

test("a workflow with anything this tool does not understand is left alone, with the reason", () => {
  const why = (text) => migration(text, parseYaml)?.reason;
  assert.match(why(own(BASE + SAFE + "      - run: bun scripts/after.mjs\n")), /after the deploy/);
  assert.match(why(own(BASE + "      - run: bun scripts/before.mjs\n        env:\n          X: y\n" + SAFE)), /environment variables/);
  assert.match(why(own(BASE + SAFE.replace("bunx wrangler@4 deploy", "for i in 1 2; do bunx wrangler@4 deploy && exit 0; done"))), /plain wrangler deploy/);
  assert.match(why(own(BASE + SAFE.replace("          deploy:", "          drill: true\n          deploy:"))), /drill/);
  assert.match(why(own(BASE + "      - uses: some/action@v1\n" + SAFE)), /some\/action/);
  assert.match(why(own(BASE + SAFE, "    defaults:\n      run:\n        shell: bash\n")), /defaults/);
  assert.match(why(own(BASE + SAFE) + "  other:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo\n"), /other jobs/);
  assert.match(why(own(BASE + SAFE).replace("github.event_name != 'pull_request'", "secrets.X != ''")), /condition/);
});

test("a workflow with no Worker deployed by its own safe-deploy step is not touched", () => {
  assert.equal(migration(own(BASE + SAFE.replace("bunx wrangler@4 deploy", "bunx wrangler@4 pages deploy dist --project-name a")), parseYaml), null);
  assert.equal(migration("name: Check\non: push\njobs:\n  t:\n    runs-on: ubuntu-latest\n    steps:\n      - run: bun test\n", parseYaml), null);
  assert.equal(migration(workflow("https://a.flisk.si"), parseYaml), null);
});

test("a token check in the deploy command and a health check after it are carried over", () => {
  const deploy = SAFE.replace("          deploy: bunx wrangler@4 deploy\n", `          deploy: |\n            [ -n "$CLOUDFLARE_API_TOKEN" ] || { echo "::error::no token"; exit 1; }\n            bunx wrangler@4 deploy\n`);
  const m = migration(own(BASE + deploy + "      - run: curl --fail --silent --retry 5 https://a.flisk.si/health\n"), parseYaml);
  assert.equal(m.reason, undefined);
  assert.match(m.text, /checks: \|\n {8}\/ 200\n {8}\/health 200\n/);
});

test("anything else after the deploy is still left alone", () => {
  const why = (step) => migration(own(BASE + SAFE + step), parseYaml)?.reason;
  assert.match(why("      - run: curl --fail https://other.flisk.si/health\n"), /after the deploy/);
  assert.match(why("      - run: curl https://a.flisk.si/health\n"), /after the deploy/);
  assert.match(why("      - run: curl --fail https://a.flisk.si/health && rm -rf x\n"), /after the deploy/);
  assert.match(why("      - run: curl --fail https://a.flisk.si/health?x=1\n"), /after the deploy/);
});
