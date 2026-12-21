import { test } from "node:test";
import assert from "node:assert/strict";
import { benchFile, readBench } from "../lib/bench-dir.mjs";
import { planMove, rewriteText, scannable, moveText, failedChecks } from "../lib/bench-move.mjs";
import * as mcp from "../guards/mcp-server/index.mjs";
import { diffChanges } from "../lib/diff.mjs";
import { run as appendOnly } from "../guards/migrations-append-only/index.mjs";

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

test("a root path bench/x becomes docs/bench/x, a prefixed one is left alone", () => {
  assert.equal(rewriteText("README.md", 'node bench/run.mjs && "result": "bench/x.json" [a](bench/README.md)'), 'node docs/bench/run.mjs && "result": "docs/bench/x.json" [a](docs/bench/README.md)');
  assert.equal(rewriteText("x.txt", "docs/bench/x.json scripts/bench/x ~/.gel-bench-work"), "docs/bench/x.json scripts/bench/x ~/.gel-bench-work");
  assert.equal(rewriteText(".gitignore", "/bench/.work/\n"), "/docs/bench/.work/\n");
});

test("a relative path keeps pointing at the same file, from a file that stays and from one that moves", () => {
  assert.equal(rewriteText("test/a.test.js", 'import x from "../bench/x.mjs";'), 'import x from "../docs/bench/x.mjs";');
  assert.equal(rewriteText("scripts/bench/run.mjs", 'import x from "../lib/x.mjs";'), 'import x from "../lib/x.mjs";');
  assert.equal(rewriteText("docs/a.md", "[r](../bench/README.md#r)"), "[r](./bench/README.md#r)");
  assert.equal(rewriteText("bench/README.md", "[r](../README.md) [s](./results.json)"), "[r](../../README.md) [s](./results.json)");
  assert.equal(rewriteText("bench/a.mjs", 'import x from "../lib/x.mjs"; new URL("..", import.meta.url); new URL("./y.json", import.meta.url)'), 'import x from "../../lib/x.mjs"; new URL("../..", import.meta.url); new URL("./y.json", import.meta.url)');
  assert.equal(rewriteText("bench/a.mjs", 'import y from "../bench/y.mjs"'), 'import y from "../bench/y.mjs"');
});

test("scannable skips lockfiles, vendored folders and the bench folder itself", () => {
  assert.equal(scannable("README.md"), true);
  assert.equal(scannable(".gitignore"), true);
  assert.equal(scannable("bench/run.mjs"), false);
  assert.equal(scannable("node_modules/x/index.js"), false);
  assert.equal(scannable("bun.lock"), false);
  assert.equal(scannable("package-lock.json"), false);
});

const blob = (path, sha = path) => ({ path, mode: "100644", sha });

test("planMove moves data files untouched and adapts a script that finds the repo root by `..`", () => {
  const ok = planMove([blob("bench/mcp-probe.json"), blob("bench/README.md")], () => "");
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.moves.map((m) => m.to), ["docs/bench/mcp-probe.json", "docs/bench/README.md"]);
  assert.equal(ok.moves[0].content, undefined);
  const brief = 'const root = join(dirname(fileURLToPath(import.meta.url)), "..");\n// node bench/brief.mjs\nconst p = join(root, "bench", "r.json");';
  assert.equal(planMove([blob("bench/brief.mjs")], () => brief).moves[0].content, 'const root = join(dirname(fileURLToPath(import.meta.url)), "../..");\n// node docs/bench/brief.mjs\nconst p = join(root, "docs", "bench", "r.json");');
  assert.equal(moveText("bench/b.mjs", 'join(new URL("..", import.meta.url).pathname, "bench", "r.json")'), 'join(new URL("../..", import.meta.url).pathname, "docs", "bench", "r.json")');
  assert.equal(moveText("bench/t.mjs", 'mkdirSync(join(root, "bench"));'), 'mkdirSync(join(root, "docs", "bench"), { recursive: true });');
  assert.equal(moveText("bench/run.sh", 'cd "$(dirname "$0")/.."'), 'cd "$(dirname "$0")/../.."');
});

test("planMove leaves a script it cannot prove, a clash in docs/bench/, a link and no bench/", () => {
  assert.match(planMove([blob("bench/a.mjs")], () => 'const d = ["bench"]').why, /cannot follow/);
  assert.match(planMove([blob("bench/run.sh")], () => 'here=$(pwd); cat "$here/../x"').why, /cannot follow/);
  assert.match(planMove([blob("bench/a.mjs")], () => "", { existing: ["docs/bench/a.mjs"] }).why, /already exists/);
  // a measurement already at the new path wins; the old copy goes
  assert.equal(planMove([blob("bench/a.json")], () => "", { existing: ["docs/bench/a.json"] }).moves[0].drop, true);
  assert.deepEqual(failedChecks([{ name: "a", conclusion: "failure" }, { name: "b", conclusion: "success" }, { name: "c", conclusion: null }]), ["a"]);
  assert.match(planMove([], () => "").why, /no bench/);
  assert.match(planMove([{ ...blob("bench/l"), mode: "120000" }], () => "").why, /link/);
});

test("moving a benchmark's migrations into docs/bench is not a rename, editing or moving them elsewhere is", () => {
  const move = (from, file, score) => diffChanges("/repo", "base", () => `${score}\0${from}\0${file}\0`);
  const sql = "bench/shop/db/migrations/001.sql";
  assert.equal(appendOnly({ changes: move(sql, `docs/${sql}`, "R100") }).pass, true);
  for (const [from, file, score] of [[sql, `docs/${sql}`, "R097"], [sql, "db/migrations/001.sql", "R100"], ["db/migrations/001.sql", "docs/db/migrations/001.sql", "R100"]]) {
    assert.equal(appendOnly({ changes: move(from, file, score) }).pass, false, `${from} -> ${file} ${score}`);
  }
});
