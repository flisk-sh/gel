// 2026-12-24 in flisk-cli: Dependabot moved every flisk-sh/.github pin to the newest commit, then the safe-deploy producer moved
// its own one back, and the repo's pin check failed on every pull request (flisk-sh/flisk-cli#1289). Setup and plan together.
import { test } from "node:test";
import assert from "node:assert/strict";
import safeDeploy from "../lib/batch/safe-deploy.mjs";

const NEWEST = "5".repeat(40), ACTION = "1".repeat(40), OLD = "0".repeat(40);
const commit = (sha, date) => ({ sha, commit: { committer: { date } } });
const api = (path) => {
  if (path.includes("/releases/latest")) return { tag_name: "v1.5.0" };
  if (path.includes("commits?path=")) return [commit(ACTION, "2026-12-20T00:00:00Z")]; // the last change of the action
  if (path.includes("/.github/commits?")) return [commit(NEWEST, "2026-12-24T00:00:00Z"), commit(ACTION, "2026-12-20T00:00:00Z"), commit(OLD, "2026-12-01T00:00:00Z")];
  throw new Error(`not expected: ${path}`);
};
const workflow = (sha) => `name: Deploy
on:
  push:
    branches: [main]
jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: flisk-sh/.github/actions/safe-deploy@${sha} # v1.5.0
        env:
          CLOUDFLARE_API_TOKEN: \${{ secrets.CLOUDFLARE_API_TOKEN }}
        with:
          url: https://x.flisk.si
          wrangler: npx --yes wrangler@4
          deploy: npx --yes wrangler@4 deploy
`;
const plan = (sha) => safeDeploy.plan({
  repo: "flisk-sh/flisk-cli", fork: false, state: safeDeploy.setup({ api, org: "flisk-sh" }), answer: async () => "",
  workflows: () => [".github/workflows/deploy.yml"],
  read: (p) => (p.endsWith("deploy.yml") ? workflow(sha) : null),
});

test("a repo Dependabot already moved past the action's last change is left alone", async () => {
  assert.match((await plan(NEWEST)).skip, /no deploy to change/);
});

test("a repo behind the action's last change is still moved forward", async () => {
  assert.match((await plan(OLD)).files[0].content, new RegExp(`safe-deploy@${ACTION} # v1\\.5\\.0`));
});
