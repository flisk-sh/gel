// The safe-deploy and deploy-event producers of the batch branch: the same rewrites their own jobs make.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PRODUCERS } from "../lib/batch/index.mjs";
import { planRepo } from "../lib/batch/plan.mjs";
import safeDeploy, { safeDeploys, wranglerConfig, TITLE as SAFE } from "../lib/batch/safe-deploy.mjs";
import deployEvent, { deployEvents, TITLE as EVENT_TITLE } from "../lib/batch/deploy-event.mjs";
import { ensureDeployEvent } from "../lib/deploy-event.mjs";
import { findDeploy } from "../lib/safe-deploy.mjs";

const pin = { ref: "a".repeat(40), version: "v1.4.0 (+aaaaaaa)" };
const wf = (on = "  push:\n    branches: [main]\n  workflow_dispatch:\n") => `name: deploy\non:\n${on}jobs:\n  deploy:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - name: Deploy\n        env:\n          CLOUDFLARE_API_TOKEN: \${{ secrets.CLOUDFLARE_API_TOKEN }}\n        run: bunx wrangler@4 deploy\n`;
const ok = async () => "";

test("the batch plans its producers in this order", () => {
  assert.deepEqual(PRODUCERS.map((p) => p.name), ["pin", "ci-trim", "deploy-event", "safe-deploy", "deploy-workflow", "codeowners", "mcp-probe", "bench-refresh", "dependabot-alerts", "icons", "shared-pages", "site-chrome", "third-party-hosts", "sitemap", "every-site", "principles", "service-jwt", "template-tags", "install-deps", "sync-retry", "portal-kit", "menu", "game-list", "tool-list"]);
  assert.equal(safeDeploy.gelOnly, false);
  assert.equal(deployEvent.gelOnly, false);
  assert.equal(safeDeploy.title, SAFE);
  assert.equal(deployEvent.title, EVENT_TITLE);
});

test("deploy-event adds the event to each deploy workflow, as Ensure deploy event does", () => {
  const out = deployEvents([["a.yml", wf()], ["b.yml", "name: lint\non:\n  pull_request:\njobs: {}\n"], ["c.yml", null]]);
  assert.equal(out.deploys, 1);
  assert.deepEqual(out.files, [{ path: "a.yml", content: ensureDeployEvent(wf()) }]);
  assert.equal(deployEvents([["a.yml", ensureDeployEvent(wf())]]).files.length, 0);
  assert.equal(deployEvent.plan({ read: () => wf(), workflows: () => ["a.yml"], fork: false }).label, "deploy-event");
  assert.match(deployEvent.plan({ read: () => "x", workflows: () => ["a.yml"] }).skip, /no deploy workflow/);
  assert.equal(deployEvent.due(new Date("2026-12-22T07:29:00Z")), true);
  assert.equal(deployEvent.due(new Date("2026-12-22T13:29:00Z")), false);
});

test("safe-deploy wraps a deploy whose site answers, and leaves one that does not to a person", async () => {
  const files = { "wrangler.toml": 'name = "x"\nroutes = [{ pattern = "x.flisk.si", custom_domain = true }]\n' };
  const read = (p) => files[p] ?? null;
  const out = await safeDeploys([["a.yml", wf()]], read, pin, ok);
  assert.equal(out.files.length, 1);
  assert.match(out.files[0].content, new RegExp(`safe-deploy@${pin.ref} # v1\\.4\\.0`));
  assert.deepEqual(out.urls, [{ path: "a.yml", url: "https://x.flisk.si" }]);
  const down = await safeDeploys([["a.yml", wf()]], read, pin, async (u) => `${u} answers 503`);
  assert.deepEqual(down.files, []);
  assert.match(down.notes[0], /answers 503/);
  const noDomain = await safeDeploys([["a.yml", wf()]], () => null, pin, ok);
  assert.match(noDomain.notes[0], /names no custom domain/);
});

test("safe-deploy moves an old pin of the action, and leaves a current one", async () => {
  const files = { "wrangler.toml": 'routes = [{ pattern = "x.flisk.si", custom_domain = true }]\n' };
  const wrapped = (await safeDeploys([["a.yml", wf()]], (p) => files[p] ?? null, { ref: "b".repeat(40), version: "v1.3.0 (+bbbbbbb)" }, ok)).files[0].content;
  assert.equal(findDeploy(wrapped), null);
  const moved = await safeDeploys([["a.yml", wrapped]], () => null, pin, ok);
  assert.deepEqual(moved.urls, [{ path: "a.yml" }]);
  assert.match(moved.files[0].content, new RegExp(`@${pin.ref}`));
  assert.deepEqual((await safeDeploys([["a.yml", moved.files[0].content]], () => null, pin, ok)).files, []);
});

test("the Wrangler config is read next to the deploy", () => {
  const seen = [];
  wranglerConfig((p) => { seen.push(p); return null; }, "./apps/web");
  assert.deepEqual(seen, ["apps/web/wrangler.toml", "apps/web/wrangler.jsonc", "apps/web/wrangler.json"]);
});

test("deploy-event and safe-deploy on one workflow: the second sees the first's file", async () => {
  const files = { ".github/workflows/deploy.yml": wf(), "wrangler.toml": 'routes = [{ pattern = "x.flisk.si", custom_domain = true }]\n' };
  const ctx = { repo: "flisk-sh/x", read: (p) => files[p] ?? null, workflows: () => [".github/workflows/deploy.yml"], fork: false, states: new Map([["safe-deploy", { pin }]]) };
  const sd = { ...safeDeploy, plan: (c) => safeDeploy.plan({ ...c, answer: ok }) };
  const { planned, failed } = await planRepo([deployEvent, sd], ctx);
  assert.deepEqual(failed, []);
  assert.deepEqual(planned.map((p) => p.producer.name), ["deploy-event", "safe-deploy"]);
  const last = planned[1].files[0].content;
  assert.match(last, /repository_dispatch:/, "safe-deploy kept the event deploy-event added");
  assert.match(last, /actions\/safe-deploy@/);
});
