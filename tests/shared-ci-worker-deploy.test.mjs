import { test } from "node:test";
import assert from "node:assert/strict";
import { run } from "../house/flisk/shared-ci/index.mjs";

const wf = (deploy) => `name: W
on:
  push:
    branches: [main]
jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: flisk-sh/.github/actions/safe-deploy@main
        with:
          url: https://a.flisk.si
          deploy: ${deploy}
`;
const check = (deploy) => {
  const f = ".github/workflows/deploy.yml";
  return run({ files: [f], read: async () => wf(deploy), ctx: { repo: "flisk-sh/site" } });
};

test("a Worker deployed by its own steps inside safe-deploy fails", async () => {
  const r = await check("npx wrangler@4 deploy");
  assert.equal(r.pass, false);
  assert.match(JSON.stringify(r.findings), /deploy-worker\.yml/);
});

test("a Pages deploy through safe-deploy still passes", async () => {
  assert.equal((await check("npx wrangler@4 pages deploy dist --project-name a")).pass, true);
});
