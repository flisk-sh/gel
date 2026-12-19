import { test } from "node:test";
import assert from "node:assert/strict";
import { ensureDeployEvent, skipReason, testsEventInShell } from "../lib/deploy-event.mjs";

const deploy = (on, job = "") => `name: deploy\non:\n${on}\npermissions:\n  contents: read\njobs:\n  deploy:\n${job}    runs-on: ubuntu-latest\n    steps:\n      - run: npx wrangler deploy\n        env:\n          CLOUDFLARE_API_TOKEN: \${{ secrets.CLOUDFLARE_API_TOKEN }}\n`;

test("a push deploy with workflow_dispatch gains the event at the end of on:", () => {
  const out = ensureDeployEvent(deploy("  push:\n    branches: [main]\n  workflow_dispatch:\n"));
  assert.match(out, /  workflow_dispatch:\n  # flisk-sh\/secrets[^\n]*\n  repository_dispatch:\n    types: \[deploy-token-rotated\]\n\n?permissions:/);
});

test("a workflow_run deploy deploys on the event the way a manual run does", () => {
  const job = "    if: github.event_name == 'workflow_dispatch' || github.event.workflow_run.conclusion == 'success'\n";
  const out = ensureDeployEvent(deploy("  workflow_run:\n    workflows: [check]\n    types: [completed]\n    branches: [main]\n  workflow_dispatch:\n", job));
  assert.match(out, /if: \(github\.event_name == 'workflow_dispatch' \|\| github\.event_name == 'repository_dispatch'\) \|\| github\.event\.workflow_run\.conclusion == 'success'/);
});

test("a multi-line condition is rewritten too", () => {
  const job = "    if: >-\n      (github.event_name == 'workflow_dispatch' || github.event.workflow_run.conclusion == 'success') &&\n      (github.event_name != 'workflow_run' || x)\n";
  const out = ensureDeployEvent(deploy("  workflow_run:\n    workflows: [Check]\n    types: [completed]\n  workflow_dispatch:\n", job));
  assert.match(out, /\(\(github\.event_name == 'workflow_dispatch' \|\| github\.event_name == 'repository_dispatch'\) \|\| github\.event\.workflow_run/);
  assert.match(out, /github\.event_name != 'workflow_run'/, "other conditions stay");
});

test("without workflow_dispatch, a push-only step condition accepts the event", () => {
  const out = ensureDeployEvent(deploy("  push:\n    branches: [main]\n  pull_request:\n").replace("      - run: npx", "      - if: github.event_name == 'push'\n        run: npx"));
  assert.match(out, /- if: \(github\.event_name == 'push' \|\| github\.event_name == 'repository_dispatch'\)/);
  assert.doesNotMatch(out, /'pull_request' \|\|/);
});

test("a four-space on: block keeps its indent, and comments after on: stay after the trigger", () => {
  const text = "on:\n    push:\n        branches: [main]\n\n# deploy\njobs:\n  d:\n    steps:\n      - run: echo ${{ secrets.CLOUDFLARE_API_TOKEN }}\n";
  const out = ensureDeployEvent(text);
  assert.match(out, /^on:\n    push:\n        branches: \[main\]\n    # flisk[^\n]*\n    repository_dispatch:\n        types: \[deploy-token-rotated\]\n\n# deploy\njobs:/);
});

test("a workflow that already has the event is left as it is", () => {
  const once = ensureDeployEvent(deploy("  push:\n  workflow_dispatch:\n"));
  assert.equal(ensureDeployEvent(once), null);
});

test("only deploys after a merge that read the token qualify", () => {
  assert.equal(skipReason(deploy("  push:\n    branches: [main]\n")), null);
  assert.equal(skipReason(deploy("  workflow_run:\n    workflows: [check]\n")), null);
  assert.match(skipReason(deploy("  workflow_dispatch:\n")), /no push or workflow_run/);
  assert.match(skipReason("on:\n  push:\njobs: {}\n"), /does not read/);
  assert.match(skipReason("on: [push]\njobs:\n  d:\n    steps:\n      - run: echo ${{ secrets.CLOUDFLARE_API_TOKEN }}\n"), /not a block/);
});

test("a shell test of the event name is kept, and reported", () => {
  const text = deploy("  push:\n  workflow_dispatch:\n").replace("      - run: npx", '      - run: if [ "${GITHUB_EVENT_NAME}" = "workflow_dispatch" ]; then exit 0; fi\n      - run: npx');
  assert.equal(skipReason(text), null);
  assert.ok(testsEventInShell(text));
  assert.match(ensureDeployEvent(text), /\[ "\$\{GITHUB_EVENT_NAME\}" = "workflow_dispatch" \]/);
  assert.equal(testsEventInShell(deploy("  push:\n")), false);
});
