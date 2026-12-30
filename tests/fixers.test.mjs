import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FIXERS, FIXER_NAMES, PR_FIXERS, outsideOf, mcpNotSelfMerging, waitsOn } from "../lib/fixers.mjs";
import { waitsFor } from "../ledger/chats.mjs";
import { GUARD_NAMES } from "../lib/guards.mjs";

const src = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

test("every fixer fixes a guard GEL has", () => {
  for (const n of FIXER_NAMES) assert.ok(GUARD_NAMES.includes(n), n);
});

test("no script keeps its own copy of the fixer list", () => {
  for (const f of ["bin/gel.mjs", "scripts/autofix.mjs", "scripts/fix-pr.mjs"]) {
    assert.doesNotMatch(src(f), /\["pinned-actions", "sonar-patterns", "crawl-trap"\]/, f);
    assert.match(src(f), /lib\/fixers\.mjs/, f);
  }
});

test("fixers that need the network or a model stay out of pull requests", () => {
  assert.deepEqual(PR_FIXERS, ["pinned-actions", "sonar-patterns", "crawl-trap", "directory-policy", "workflow-checkout-safety", "shared-files", "workflow-job-permissions", "install-ignore-scripts", "frozen-install", "workflow-pipe-to-shell", "workflow-global-install", "docker-hardening", "curl-https-only", "shell-install-scripts", "html-sanitization", "vite-client-types", "package-metadata", "file-url-path", "path-split", "event-key", "workflow-timeouts"]);
  assert.equal(FIXERS["crawl-trap"].autoMerge, false, "crawler policy is merged by a person");
  // the ledger has to be able to read what such a draft waits for
  for (const [name, f] of Object.entries(FIXERS)) for (const what of Object.values(f.waits ?? {})) assert.equal(waitsFor(`text\n\nWaits for: ${what}`).what, what, name);
  assert.deepEqual([FIXERS["redundant-npm-install"].autoMerge, Object.keys(FIXERS["redundant-npm-install"].waits)], [true, ["flisk-sh/flisk-cli"]], "only flisk-cli decides itself");
  assert.deepEqual([waitsOn("privacy-page", "flisk-sh/videos"), waitsOn("redundant-npm-install", "flisk-sh/bot")], ["the owner, to approve the new privacy text", undefined]);
  assert.equal(FIXERS["wrangler-observability"].autoMerge, true, "the owner let GEL merge Worker logs (ADR 0050)");
});

test("each fixer may touch only its own kind of file", () => {
  assert.deepEqual(outsideOf("pinned-actions", [".github/workflows/ci.yml", "src/a.ts"]), ["src/a.ts"]);
  assert.deepEqual(outsideOf("mcp-server", ["docs/bench/mcp-probe.json", "src/core/mcp.ts", "tests/mcp.test.ts", "docs/gel.json"]), ["tests/mcp.test.ts"]);
  assert.deepEqual(outsideOf("sonar-patterns", ["docs/gel.json", "scripts/install", "a.py"]), ["a.py"]);
});

test("every write workflow gets its token from the gel-token action, never the personal token alone", () => {
  for (const f of ["autofix.yml", "batch.yml", "promote.yml", "board-agent.yml"]) {
    const w = src(`.github/workflows/${f}`);
    assert.match(w, /uses: \.\/\.github\/actions\/gel-token/, f);
    assert.doesNotMatch(w, /GH_TOKEN: \$\{\{ secrets\.GEL_AUTOFIX_GITHUB_TOKEN/, f);
  }
});

test("an MCP fix merges itself only where GEL can probe the live server afterwards", () => {
  const url = "https://x.flisk.si/mcp";
  const cfg = { mcp_server: { url } };
  const probe = (status, ok) => ({ url, steps: [{ step: "initialize", ok, status }] });
  assert.equal(mcpNotSelfMerging(cfg, probe(200, true)), null);
  assert.match(mcpNotSelfMerging({}, probe(200, true)), /declares no mcp_server\.url/);
  assert.match(mcpNotSelfMerging(cfg, null), /no committed probe/);
  assert.match(mcpNotSelfMerging(cfg, { ...probe(200, true), url: "https://other/mcp" }), /no committed probe/);
  assert.match(mcpNotSelfMerging(cfg, probe(401, false)), /did not get through initialize \(HTTP 401\)/);
});
