import { test } from "node:test";
import assert from "node:assert/strict";
import { benchFile, readBench } from "../lib/bench-dir.mjs";
import { planMove, rewriteRefs, scannable } from "../lib/bench-move.mjs";
import * as mcp from "../guards/mcp-server/index.mjs";

test("benchFile keeps the new path, and falls back to the old home only when that is all there is", () => {
  assert.equal(benchFile("docs/bench/mcp-probe.json", ["docs/bench/mcp-probe.json", "bench/mcp-probe.json"]), "docs/bench/mcp-probe.json");
  assert.equal(benchFile("docs/bench/mcp-probe.json", ["bench/mcp-probe.json"]), "bench/mcp-probe.json");
  assert.equal(benchFile("docs/bench/mcp-probe.json", []), "docs/bench/mcp-probe.json");
  assert.equal(benchFile("custom/probe.json", ["probe.json"]), "custom/probe.json");
});

test("readBench reads the old home when the new one is empty", () => {
  const files = { "bench/perf-baseline.json": "{}" };
  assert.equal(readBench((f) => files[f] ?? null, "docs/bench/perf-baseline.json"), "{}");
  assert.equal(readBench((f) => files[f] ?? null, "docs/bench/other.json"), null);
});

test("mcp-server reads a probe that is still in bench/ at the root", async () => {
  const probe = JSON.stringify({ url: "https://x.example/mcp", measuredAt: new Date().toISOString(), ok: true, steps: [] });
  const files = { "docs/gel.json": JSON.stringify({ mcp_server: { url: "https://x.example/mcp" } }), "bench/mcp-probe.json": probe };
  const res = await mcp.run({ files: Object.keys(files), cfg: { mcp_server: { url: "https://x.example/mcp" } }, read: (f) => files[f] ?? null, ctx: {} });
  assert.ok(!res.findings.some((f) => /is missing/.test(f.message)), JSON.stringify(res.findings));
});

test("rewriteRefs points root bench/ paths at docs/bench/ and leaves prefixed ones alone", () => {
  assert.equal(rewriteRefs('node bench/run.mjs && "result": "bench/x.json" [a](bench/README.md)'), 'node docs/bench/run.mjs && "result": "docs/bench/x.json" [a](docs/bench/README.md)');
  assert.equal(rewriteRefs("docs/bench/x.json ../bench/x.json ~/.gel-bench-work"), "docs/bench/x.json ../bench/x.json ~/.gel-bench-work");
  assert.equal(rewriteRefs("see ./bench/README.md#results"), "see ./docs/bench/README.md#results");
});

test("scannable skips lockfiles, vendored folders and the bench folder itself", () => {
  assert.equal(scannable("README.md"), true);
  assert.equal(scannable("bench/run.mjs"), false);
  assert.equal(scannable("node_modules/x/index.js"), false);
  assert.equal(scannable("bun.lock"), false);
  assert.equal(scannable("package-lock.json"), false);
});

const blob = (path, sha = path) => ({ path, type: "blob", mode: "100644", sha });

test("planMove moves data files and refuses a script that finds its place by a path", () => {
  const tree = [blob("bench/mcp-probe.json"), blob("bench/README.md"), blob("README.md")];
  const ok = planMove(tree, () => "");
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.moves.map((m) => m.to), ["docs/bench/mcp-probe.json", "docs/bench/README.md"]);
  const scripts = { "bench/run.mjs": 'import x from "../lib/x.mjs"' };
  assert.match(planMove([blob("bench/run.mjs")], (p) => scripts[p]).why, /by a path/);
  assert.match(planMove([blob("bench/run.mjs")], () => "const here = import.meta.url").why, /by a path/);
  assert.equal(planMove([blob("bench/run.mjs")], () => "console.log(1)").ok, true);
});

test("planMove leaves a repo that already has docs/bench/ and a repo with no bench/", () => {
  assert.match(planMove([blob("bench/a.json"), blob("docs/bench/b.json")], () => "").why, /already exists/);
  assert.match(planMove([blob("README.md")], () => "").why, /no bench/);
  assert.match(planMove([{ ...blob("bench/l"), mode: "120000" }], () => "").why, /link/);
});
