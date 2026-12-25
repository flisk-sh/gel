// 2026-12-24: gel#643 was brought up to main and merged, and gel#645 and #646, green for 20 minutes, were held for it until the
// run ended. The run after a dogfood run made one pass, before the 10 minutes after the push were over (docs/adr/0051).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { mergeStay } from "../lib/heartbeat.mjs";

const script = fileURLToPath(new URL("../scripts/merge-green.mjs", import.meta.url));

// A gh that remembers: an update brings a pull request up to main, a merge puts every other one behind it again.
const fakeGh = (file) => `#!${process.execPath}
const fs = require("node:fs"), file = ${JSON.stringify(file)};
const s = JSON.parse(fs.readFileSync(file, "utf8"));
const save = () => fs.writeFileSync(file, JSON.stringify(s));
const a = process.argv.slice(2), out = (v) => console.log(JSON.stringify(v));
const at = new Date(Date.now() - 3600000).toISOString();
const path = a.find((x) => x.startsWith("repos/")) ?? "";
const bySha = () => s.prs.find((p) => path.includes("sha" + p.n));
if (a[0] === "search") out(a.includes("--created") ? s.prs.filter((p) => !p.merged).map((p) => ({ url: p.url, repository: { name: p.repo } })) : []);
else if (a[0] === "pr" && a[1] === "view") {
  const p = s.prs.find((x) => x.url === a[2]);
  if (!p) out({ state: "CLOSED" });
  else out({ url: p.url, state: p.merged ? "MERGED" : "OPEN", createdAt: at, isDraft: false, labels: [], isCrossRepository: false, headRefName: "claude/x" + p.n, headRefOid: "sha" + p.n, baseRefName: "main", reviewDecision: "", reviews: [], mergeable: "MERGEABLE", commits: [{ committedDate: at, authors: [] }], author: { login: "odykyi" }, title: "t", body: "", files: [] });
} else if (a[0] === "pr" && a[1] === "merge") {
  const p = s.prs.find((x) => x.url === a[2]);
  if (p.behind) { console.error("merged behind main"); process.exit(1); }
  p.merged = true; s.log.push("merge " + p.n); for (const q of s.prs) if (q !== p) q.behind = 1; save();
} else if (path.includes("/update-branch")) {
  const p = s.prs.find((x) => path.includes("/pulls/" + x.n + "/"));
  p.behind = 0; p.updated = true; s.log.push("update " + p.n); save(); out({});
} else if (a[1] === "graphql") out({ data: { search: { pageInfo: { hasNextPage: false }, nodes: [] } } });
else if (path.includes("/activity?")) { const n = decodeURIComponent(path).match(/claude\\/x(\\d+)/)[1]; out([{ activity_type: "branch_creation", after: "sha" + n, actor: { login: "odykyi" } }]); }
else if (path.includes("/compare/")) out({ behind_by: bySha().behind });
else if (path.includes("check-runs")) {
  const p = bySha(), running = p.running > 0;
  if (running) { p.running--; save(); }
  out({ total_count: 1, check_runs: [{ id: 1, name: "test", status: running ? "in_progress" : "completed", conclusion: running ? null : p.updated && p.fails ? "failure" : "success", started_at: at }] });
} else if (path.includes("/annotations")) out([]);
else if (path.includes("/status")) out({ statuses: [] });
else out({ default_branch: "main", private: false, login: "gel", id: 1 });
`;

const pr = (n, over = {}) => ({ n, repo: "gel", url: `https://github.com/o/gel/pull/${n}`, behind: 1, running: 0, ...over });

const run = (prs, args) => {
  const dir = mkdtempSync(join(tmpdir(), "merge-turns-"));
  try {
    const gh = join(dir, "gh"), file = join(dir, "state");
    writeFileSync(gh, fakeGh(file));
    writeFileSync(file, JSON.stringify({ prs, log: [] }));
    chmodSync(gh, 0o755);
    const out = execFileSync(process.execPath, [script, "--org", "o", "--apply", "--every", "0", ...args], { encoding: "utf8", timeout: 60_000, env: { ...process.env, GH_BIN: gh, GEL_PAUSE: "", GEL_CONTRIBUTORS_PAUSE: "", GEL_BOT_LOGIN: "" } });
    return { out, log: JSON.parse(readFileSync(file, "utf8")).log };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

test("three green pull requests in gel merge in one run, each tested on the main the one before it made", () => {
  const { out, log } = run([pr(1), pr(2), pr(3)], ["--wait", "1"]);
  assert.deepEqual(log, ["update 1", "merge 1", "update 2", "merge 2", "update 3", "merge 3"], out);
});

test("one that fails on today's main gives its turn to the next", () => {
  const { out, log } = run([pr(1, { fails: true }), pr(2)], ["--wait", "1"]);
  assert.deepEqual(log, ["update 1", "update 2", "merge 2"], out);
});

test("--wait-for stays for the named repository and for no other", () => {
  const other = pr(2, { repo: "chat", url: "https://github.com/o/chat/pull/2", behind: 0, running: 2 });
  assert.deepEqual(run([pr(1, { behind: 0, running: 2 })], ["--wait", "1", "--wait-for", "gel"]).log, ["merge 1"]);
  assert.deepEqual(run([other], ["--wait", "1", "--wait-for", "gel"]).log, []);
  assert.deepEqual(run([other], ["--wait", "1"]).log, ["merge 2"]);
});

test("the run after a dogfood run outlasts the 10 minutes after a push", () => {
  const w = readFileSync(new URL("../.github/workflows/merge-green.yml", import.meta.url), "utf8");
  const now = new Date();
  assert.ok(mergeStay("workflow_run", [{ event: "schedule", conclusion: "success", created_at: now.toISOString() }], now).wait > 10);
  // without an answer of the step before it, a run is a full one
  assert.match(w, /run: node scripts\/merge-stay\.mjs/);
  assert.match(w, /WAIT: \$\{\{ steps\.stay\.outputs\.wait \|\| '30' \}\}/);
  assert.match(w, /WAIT_FOR: \$\{\{ steps\.stay\.outputs\.wait_for \}\}/);
});
