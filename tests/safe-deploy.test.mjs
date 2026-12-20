import { test } from "node:test";
import assert from "node:assert/strict";
import { findDeploy, repin, siteUrl, land, stuck, OFF } from "../lib/safe-deploy.mjs";

const SHA = "a".repeat(40);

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
  assert.equal(found.apply("https://x.flisk.si", SHA), workflow(`      - name: Deploy
        if: github.ref == 'refs/heads/main'
        # Checks the live site and rolls back a deploy that broke it (flisk-sh/.github ADR-0001). Added by flisk-sh/gel.
        uses: flisk-sh/.github/actions/safe-deploy@${SHA} # main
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
  const out = found.apply("https://x.flisk.si", SHA);
  assert.match(out, /      - name: Deploy, check and roll back if broken\n/);
  assert.match(out, /          working-directory: services\/web\n          wrangler: npx wrangler\n          deploy: \|\n            npx wrangler deploy\n      # after the deploy\n/);
});

test("a comment inside the step is kept, once", () => {
  const out = findDeploy(workflow("      - name: Deploy\n        # pinned on purpose\n        run: npx wrangler@4.1.0 deploy")).apply("https://x.flisk.si", SHA);
  assert.equal(out.split("# pinned on purpose").length, 2);
  assert.match(out, /wrangler: npx wrangler@4\.1\.0\n/);
});

test("the runner keeps its own flags, so the action can run the same Wrangler to roll back", () => {
  const out = findDeploy(workflow("      - run: npx --yes --ignore-scripts wrangler@4.1.0 deploy")).apply("https://x.flisk.si", SHA);
  assert.match(out, /  wrangler: npx --yes --ignore-scripts wrangler@4\.1\.0\n/);
  assert.match(findDeploy(workflow("      - run: corepack wrangler@4 deploy")).skip, /how Wrangler is run/);
});

test("wrangler-action becomes the same deploy, with its token in env", () => {
  const out = findDeploy(workflow(`      - uses: cloudflare/wrangler-action@abc # v3
        if: env.CLOUDFLARE_API_TOKEN != ''
        with:
          apiToken: \${{ secrets.CLOUDFLARE_API_TOKEN }}
          accountId: \${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
          command: deploy`)).apply("https://x.flisk.si", SHA);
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
  const once = findDeploy(workflow("      - run: npx wrangler deploy")).apply("https://x.flisk.si", SHA);
  assert.equal(findDeploy(once), null);
});

test("the address is the first custom domain, in toml, table and jsonc form", () => {
  assert.equal(siteUrl('name = "a"\nroutes = [{ pattern = "flisk.sh/a*", zone_name = "flisk.sh" }, { pattern = "a.flisk.si", custom_domain = true }]\n'), "https://a.flisk.si");
  assert.equal(siteUrl('[[routes]]\npattern = "b.flisk.si"\ncustom_domain = true\n'), "https://b.flisk.si");
  assert.equal(siteUrl('// c\n{ "name": "c", "routes": [{ "pattern": "c.flisk.si", "custom_domain": true }] }'), "https://c.flisk.si");
  assert.equal(siteUrl('/* a */\n// b\n{ "env": { "x": {} }, "routes": [{ "pattern": "e.flisk.si", "custom_domain": true }] }'), null, "json with env sections");
  assert.equal(siteUrl('name = "d"\n# routes = [{ pattern = "no.flisk.si", custom_domain = true }]\n[env.staging]\nroutes = [{ pattern = "s.flisk.si", custom_domain = true }]\n'), null);
});

test("a workflow on the action follows its newest commit, and a cut wrangler line is completed", () => {
  const old = "      - uses: flisk-sh/.github/actions/safe-deploy@main\n        with:\n          wrangler: wrangler@4.1.0\n          deploy: |\n            npx --yes --ignore-scripts wrangler@4.1.0 deploy\n";
  const out = repin(old, SHA);
  assert.match(out, new RegExp(`safe-deploy@${SHA} # main\n`));
  assert.match(out, /wrangler: npx --yes --ignore-scripts wrangler@4\.1\.0\n/);
  assert.equal(repin(out, SHA), null, "already current");
  assert.equal(repin("      - run: npx wrangler deploy\n", SHA), null);
});

const fake = ({ mergeError } = {}) => {
  const calls = [];
  const gh = (...a) => {
    calls.push(a.join(" "));
    if (a[1] === "view") return JSON.stringify({ headRefOid: "h", mergeStateStatus: "UNSTABLE" });
    if (a.includes("--squash") && mergeError) throw Object.assign(new Error("x"), { stderr: `${mergeError}\nmore` });
    return "";
  };
  return { calls, gh, api: () => ({ check_runs: [{ name: "action", conclusion: "failure" }] }) };
};

test("a PR with any failing check is not merged, and armed auto-merge is turned off", () => {
  const f = fake();
  const green = (runs) => runs.every((r) => r.conclusion === "success");
  assert.equal(land({ gh: f.gh, api: f.api, green, repo: "o/r", prUrl: "u" }).state, "waiting");
  assert.ok(f.calls.includes("pr merge u --disable-auto"));
  assert.ok(!f.calls.some((c) => c.includes("--squash")));
});

test("a green PR is merged, and a branch rule that refuses it is reported, not thrown", () => {
  const ok = fake();
  assert.equal(land({ gh: ok.gh, api: ok.api, green: () => true, repo: "o/r", prUrl: "u" }).state, "merged");
  const no = fake({ mergeError: "policy prohibits the merge" });
  assert.deepEqual(land({ gh: no.gh, api: no.api, green: () => true, repo: "o/r", prUrl: "u" }), { state: "held", why: "policy prohibits the merge" });
});

test("a failed deploy, or one skipped by a red default branch, counts as stuck", () => {
  assert.match(stuck({ conclusion: "failure", html_url: "u" }, []), /failed: u/);
  assert.match(stuck({ conclusion: "skipped" }, ["action"]), /action/);
  assert.equal(stuck({ conclusion: "skipped" }, []), "");
  assert.equal(stuck({ conclusion: "success" }, ["SonarCloud"]), "");
  assert.equal(stuck(undefined, ["x"]), "");
});
