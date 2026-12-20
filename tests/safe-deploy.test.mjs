import { test } from "node:test";
import assert from "node:assert/strict";
import { findDeploy, siteUrl, OFF } from "../lib/safe-deploy.mjs";

const workflow = (steps, job = "") => `name: deploy
on:
  push:
    branches: [main]
jobs:
  deploy:
${job}    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
${steps}
      # after the deploy
      - name: Smoke
        run: bun scripts/smoke.mjs
`;

test("a run step keeps its name, condition, commands and env, and the steps around it", () => {
  const found = findDeploy(workflow(`      - name: Deploy
        if: github.ref == 'refs/heads/main'
        env:
          CLOUDFLARE_API_TOKEN: \${{ secrets.CLOUDFLARE_API_TOKEN }}
        run: |
          bunx wrangler@4 d1 migrations apply x --remote
          bunx wrangler@4 deploy`));
  assert.equal(found.apply("https://x.flisk.si"), workflow(`      - name: Deploy
        if: github.ref == 'refs/heads/main'
        # Checks the live site and rolls back a deploy that broke it (flisk-sh/.github ADR-0001). Added by flisk-sh/gel.
        uses: flisk-sh/.github/actions/safe-deploy@main
        with:
          url: https://x.flisk.si
          wrangler: bunx wrangler@4
          deploy: |
            bunx wrangler@4 d1 migrations apply x --remote
            bunx wrangler@4 deploy
        env:
          CLOUDFLARE_API_TOKEN: \${{ secrets.CLOUDFLARE_API_TOKEN }}`));
});

test("a one-line step without a name, and a job's default working directory", () => {
  const found = findDeploy(workflow("      - run: npx wrangler deploy", "    defaults:\n      run:\n        working-directory: services/web\n"));
  assert.equal(found.directory, "services/web");
  const out = found.apply("https://x.flisk.si");
  assert.match(out, /      - name: Deploy, check and roll back if broken\n/);
  assert.match(out, /          working-directory: services\/web\n          wrangler: npx wrangler\n          deploy: \|\n            npx wrangler deploy\n      # after the deploy\n/);
});

test("a comment inside the step is kept, once", () => {
  const out = findDeploy(workflow("      - name: Deploy\n        # pinned on purpose\n        run: npx wrangler@4.1.0 deploy")).apply("https://x.flisk.si");
  assert.equal(out.split("# pinned on purpose").length, 2);
  assert.match(out, /wrangler: npx wrangler@4\.1\.0\n/);
});

test("the runner keeps its own flags, so the action can run the same Wrangler to roll back", () => {
  const out = findDeploy(workflow("      - run: npx --yes --ignore-scripts wrangler@4.1.0 deploy")).apply("https://x.flisk.si");
  assert.match(out, /  wrangler: npx --yes --ignore-scripts wrangler@4\.1\.0\n/);
  assert.match(findDeploy(workflow("      - run: corepack wrangler@4 deploy")).skip, /how Wrangler is run/);
});

test("wrangler-action becomes the same deploy, with its token in env", () => {
  const out = findDeploy(workflow(`      - uses: cloudflare/wrangler-action@abc # v3
        if: env.CLOUDFLARE_API_TOKEN != ''
        with:
          apiToken: \${{ secrets.CLOUDFLARE_API_TOKEN }}
          accountId: \${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
          command: deploy`)).apply("https://x.flisk.si");
  assert.doesNotMatch(out, /wrangler-action/);
  assert.match(out, /if: env\.CLOUDFLARE_API_TOKEN != ''\n/);
  assert.match(out, /deploy: \|\n            npx --yes wrangler@4 deploy\n        env:\n          CLOUDFLARE_API_TOKEN: \$\{\{ secrets\.CLOUDFLARE_API_TOKEN \}\}\n          CLOUDFLARE_ACCOUNT_ID: /);
});

test("what it does not fully understand is left to a person", () => {
  const skip = (steps, job) => findDeploy(workflow(steps, job)).skip;
  assert.match(skip("      - run: npx wrangler deploy --env staging"), /environment/);
  assert.match(skip("      - run: npx wrangler deploy\n      - run: npx wrangler deploy --config b.toml"), /several/);
  assert.match(skip("      - run: npx wrangler deploy\n        shell: pwsh"), /shell/);
  assert.match(skip("      - run: >\n          npx wrangler\n          deploy"), /no step|folded/);
  assert.match(skip("      - id: d\n        run: npx wrangler deploy\n      - run: echo ${{ steps.d.outputs.url }}"), /outputs/);
  assert.match(skip("      - run: npx wrangler deploy", "    strategy:\n      matrix:\n        app: [a]\n"), /matrix/);
  assert.match(skip("      - run: npm run deploy"), /no step/);
  assert.match(skip("      - run: npx wrangler deploy-something"), /no step/);
  assert.match(skip("      - uses: cloudflare/wrangler-action@v3\n        with:\n          environment: prod"), /more than a deploy/);
  assert.match(skip(`      - run: npx wrangler deploy # ${OFF}`), /turned off/);
});

test("a workflow that already uses the action is done", () => {
  const once = findDeploy(workflow("      - run: npx wrangler deploy")).apply("https://x.flisk.si");
  assert.equal(findDeploy(once), null);
});

test("the address is the first custom domain, in toml, table and jsonc form", () => {
  assert.equal(siteUrl('name = "a"\nroutes = [{ pattern = "flisk.sh/a*", zone_name = "flisk.sh" }, { pattern = "a.flisk.si", custom_domain = true }]\n'), "https://a.flisk.si");
  assert.equal(siteUrl('[[routes]]\npattern = "b.flisk.si"\ncustom_domain = true\n'), "https://b.flisk.si");
  assert.equal(siteUrl('// c\n{ "name": "c", "routes": [{ "pattern": "c.flisk.si", "custom_domain": true }] }'), "https://c.flisk.si");
  assert.equal(siteUrl('/* a */\n// b\n{ "env": { "x": {} }, "routes": [{ "pattern": "e.flisk.si", "custom_domain": true }] }'), null, "json with env sections");
  assert.equal(siteUrl('name = "d"\n# routes = [{ pattern = "no.flisk.si", custom_domain = true }]\n[env.staging]\nroutes = [{ pattern = "s.flisk.si", custom_domain = true }]\n'), null);
});

test("S8786: long inputs parse in linear time and give the same answers", () => {
  // [[routes]] tables end at the next table, a commented route does not count, and an [env.*] table cuts the config.
  assert.equal(siteUrl('[[routes]]\npattern = "x.flisk.sh/*"\nzone_name = "flisk.sh"\n\n[[routes]]\npattern = "y.flisk.si"\ncustom_domain = true\n'), "https://y.flisk.si");
  assert.equal(siteUrl('[[routes]]\npattern = "a.flisk.si"\n[vars]\ncustom_domain = true\n'), null, "a later table is not part of the route");
  assert.equal(siteUrl('  [[routes]]\n  pattern = "i.flisk.si"\n  custom_domain = true\n'), "https://i.flisk.si", "indented tables");
  assert.equal(siteUrl('name = "a"\n  [env.prod]\n[[routes]]\npattern = "p.flisk.si"\ncustom_domain = true\n'), null);
  const spaces = " ".repeat(50_000);
  const started = performance.now();
  assert.equal(siteUrl(`[[routes]]\n${spaces}\n${"\n".repeat(50_000)}${spaces}x`), null);
  assert.equal(siteUrl(`${"\n ".repeat(50_000)}#`), null);
  assert.equal(findDeploy(`jobs:\n${"\n \t".repeat(50_000)}x`).skip, "no step runs wrangler deploy");
  assert.ok(performance.now() - started < 1000, "parsing took over a second");
});

test("S8786: a container job and with: inputs are still read", () => {
  const job = (extra, step) => `jobs:\n  deploy:\n${extra}    runs-on: ubuntu-latest\n    steps:\n${step}`;
  assert.equal(findDeploy(job("    container:\n      image: node\n", "      - run: npx wrangler deploy\n")).skip, "the job runs in a container or a matrix");
  const found = findDeploy(job("", "      - uses: cloudflare/wrangler-action@v3\n        with:\n          apiToken:   ${{ secrets.T }}\n          command:deploy\n"));
  assert.ok(found.apply, "wrangler-action with a deploy command is rewritten");
  assert.match(found.apply("https://x.flisk.si"), /CLOUDFLARE_API_TOKEN: \$\{\{ secrets\.T \}\}/);
});
