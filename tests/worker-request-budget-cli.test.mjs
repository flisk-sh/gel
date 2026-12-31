// worker-request-budget judges the measurement committed to the repo, which a pull request that adds the route does not change.
import assert from "node:assert/strict";
import { test } from "node:test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const gel = join(dirname(fileURLToPath(import.meta.url)), "..", "bin", "gel.mjs");

test("a PR that adds an MCP route is judged on the measurement already in the repo", () => {
  const root = mkdtempSync(join(tmpdir(), "gel-mcp-"));
  const git = (...a) => execFileSync("git", a, { cwd: root, encoding: "utf8" });
  const put = (f, t) => { mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), t); };
  try {
    git("init", "-q", "-b", "main"); git("config", "user.email", "t@example.com"); git("config", "user.name", "t");
    put("wrangler.toml", 'name = "svc"\n');
    put("docs/bench/worker-usage.json", JSON.stringify({ measuredAt: new Date().toISOString(), dailyLimit: 100000, scripts: [{ script: "svc", requests: 1, errors: 0 }] }));
    git("add", "-A"); git("commit", "-q", "-m", "base");
    const base = git("rev-parse", "HEAD").trim();
    git("checkout", "-q", "-b", "change"); put("worker/index.js", 'export const at = "/mcp";\n'); put("wrangler.toml", 'name = "svc"\nmain = "worker/index.js"\n'); git("add", "-A"); git("commit", "-q", "-m", "c");
    const rec = join(root, "..", `gel-record-mcp-${Date.now()}.jsonl`);
    execFileSync("node", [gel, "run", "--root", root, "--base", base, "--record", rec], { encoding: "utf8", env: { ...process.env, GEL_CONFIG: '{"preset":"all"}' } });
    const res = JSON.parse(readFileSync(rec, "utf8").trim().split("\n").pop());
    rmSync(rec, { force: true });
    const budget = (res.results ?? []).find((r) => r.guard === "worker-request-budget");
    assert.equal(budget?.pass, true, JSON.stringify(budget));
  } finally { rmSync(root, { recursive: true, force: true }); }
});
