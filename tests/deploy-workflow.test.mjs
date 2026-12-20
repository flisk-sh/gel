import { test } from "node:test";
import assert from "node:assert/strict";
import { databaseReason, deploysAlready, skipReason, workflow, OFF } from "../lib/deploy-workflow.mjs";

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
