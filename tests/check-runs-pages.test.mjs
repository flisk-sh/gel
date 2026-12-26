// gel's main had 206 check runs on 2026-12-26 and the jobs read the first 100, so `selftest` could fail there without anybody
// being told. The fix list script itself runs here against a stub gh.
import { test } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { readCheckRuns } from "../lib/check-runs.mjs";
import { collectRelease } from "../lib/release-ctx.mjs";
import { collectQueue } from "../lib/queue-collect.mjs";
import { run as integrity } from "../guards/release-integrity/index.mjs";

const script = fileURLToPath(new URL("../scripts/red-defaults.mjs", import.meta.url));
const RUNS = Array.from({ length: 206 }, (_, i) => ({ id: i, name: `check ${i}`, status: "completed", conclusion: "success", started_at: "2026-12-26T00:00:00Z", app: { slug: "github-actions" } }));
RUNS[150] = { ...RUNS[150], name: "selftest", conclusion: "failure" };
const pageOf = (path) => Number(/&page=(\d+)/.exec(path)?.[1] ?? 1);
const answer = (path) => ({ total_count: RUNS.length, check_runs: RUNS.slice((pageOf(path) - 1) * 100, pageOf(path) * 100) });

test("every page is read, and a commit with one page costs one call", () => {
  const asked = [];
  assert.equal(readCheckRuns((p) => { asked.push(p); return answer(p); }, "o/r", "main").length, 206);
  assert.deepEqual(asked.map(pageOf), [1, 2, 3]);
  let calls = 0;
  assert.equal(readCheckRuns(() => { calls++; return { total_count: 1, check_runs: [RUNS[0]] }; }, "o/r", "main").length, 1);
  assert.equal(calls, 1);
});

test("a list read in part is an error, never a shorter list", () => {
  assert.throws(() => readCheckRuns((p) => (pageOf(p) === 1 ? answer(p) : { total_count: 206, check_runs: [] }), "o/r", "main"), /read 100 of 206/);
  assert.throws(() => readCheckRuns((p) => (pageOf(p) === 1 ? answer(p) : null), "o/r", "main"), /page 2 is not readable/);
});

const lostPage = (rest) => (p) => { if (!p.includes("check-runs")) return rest(p); if (pageOf(p) > 1) throw new Error("HTTP 502"); return answer(p); };

test("a release whose check runs break off is blocked, and keeps the ones that were read", () => {
  const { release } = collectRelease({ repo: "o/r", tag: "v1.0.0", sha: "c1", gh: lostPage(() => ({})) });
  assert.equal(release.checks.length, 101);
  assert.deepEqual(integrity({ cfg: { release_integrity: { changelog: false } }, ctx: { release } }).findings.map((f) => f.message), ['check "every check run after the first 100" is unreadable on the release commit']);
});

test("a queue report whose check runs break off says nothing about required checks", () => {
  const rest = (p) => (p.includes("rulesets") ? [] : p.endsWith("/status") ? { statuses: [] } : p.includes("actions/runs") ? { workflow_runs: [] } : p.includes("analyses") ? [] : { default_branch: "main", sha: "c1" });
  assert.equal(collectQueue("o/r", lostPage(rest)).reported.checks, null);
  assert.equal(collectQueue("o/r", (p) => (p.includes("check-runs") ? answer(p) : rest(p))).reported.checks.length, 206);
});

/** What the fix list says of one repository whose check run pages from `lost` on cannot be read. */
function fixList(lost = 99) {
  const dir = mkdtempSync(join(tmpdir(), "check-runs-"));
  try {
    const gh = join(dir, "gh");
    writeFileSync(gh, `#!${process.execPath}
const path = process.argv.slice(2).find((a) => /^(repos|orgs|user)/.test(a)) ?? "", out = (v) => { process.stdout.write(JSON.stringify(v)); process.exit(0); };
const page = Number(/&page=(\\d+)/.exec(path)?.[1] ?? 1), runs = ${JSON.stringify(RUNS)};
if (path.startsWith("orgs/o/repos")) out([{ name: "r", private: false, branch: "main" }]);
if (path.includes("/check-runs") && page < ${lost}) out({ total_count: runs.length, check_runs: runs.slice((page - 1) * 100, page * 100) });
if (path.endsWith("/status")) out({ statuses: [] });
if (path.includes("/pulls")) out([]);
process.stderr.write("HTTP 502"); process.exit(1);
`);
    chmodSync(gh, 0o755);
    return JSON.parse(execFileSync(process.execPath, [script, "--org", "o"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], env: { ...process.env, GH_BIN: gh, GEL_PAUSE: "", GEL_BOT_LOGIN: "" } }));
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

test("the fix list names a check that failed past the first page", () => {
  assert.deepEqual(fixList().red.map((r) => [r.repo, r.failing]), [["o/r", ["selftest"]]]);
});

test("a repository whose second page is unreadable is left out, not called green", () => {
  const list = fixList(2);
  assert.deepEqual([list.red, list.history], [[], {}]);
});
