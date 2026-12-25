// 2026-12-24: gel#643 was brought up to main and merged, and gel#645 and #646, green for 20 minutes, were held for it until the
// run ended. The run after a dogfood run made one pass, before the 10 minutes after the push were over (docs/adr/0051).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { pushedOutFull } from "../lib/merge-green.mjs";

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
else if (path.includes("/workflows/merge-green.yml/runs")) { if (!s.runs) { console.error("HTTP 403"); process.exit(1); } out({ workflow_runs: s.runs }); }
else if (path.includes("/status")) out({ statuses: [] });
else out({ default_branch: "main", private: false, login: "gel", id: 1 });
`;

const pr = (n, over = {}) => ({ n, repo: "gel", url: `https://github.com/o/gel/pull/${n}`, behind: 1, running: 0, ...over });

const run = (prs, args, runs) => {
  const dir = mkdtempSync(join(tmpdir(), "merge-turns-"));
  try {
    const gh = join(dir, "gh"), file = join(dir, "state");
    writeFileSync(gh, fakeGh(file));
    writeFileSync(file, JSON.stringify({ prs, runs, log: [] }));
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
  assert.ok(Number(w.match(/WAIT: .*'workflow_run' && '(\d+)'/)[1]) > 10);
  assert.match(w, /WAIT_FOR: .*'workflow_run' && 'gel' \|\| ''/);
});

// Newest first. 2026-12-24: the full run started at 23:47 was cancelled at 23:50 by one that stays for gel alone.
const r = (id, event, conclusion) => ({ id, event, conclusion });
const self = r(9, "workflow_run", null);

test("a run knows that it pushed a full run out of the line", () => {
  assert.equal(pushedOutFull([self, r(8, "workflow_dispatch", "cancelled"), r(7, "schedule", "success")], "9"), true);
  assert.equal(pushedOutFull([self, r(8, "workflow_run", "cancelled"), r(7, "workflow_dispatch", "cancelled")], 9), true, "through another one");
  assert.equal(pushedOutFull([r(10, "workflow_run", null), self, r(8, "schedule", "cancelled")], 9), true, "a newer run changes nothing");
});

test("a run that pushed out no full run, or comes after one that made up for it, stays for gel alone", () => {
  assert.equal(pushedOutFull([self, r(8, "workflow_run", "cancelled"), r(7, "schedule", "success")], 9), false);
  assert.equal(pushedOutFull([self, r(8, "workflow_run", "success"), r(7, "workflow_dispatch", "cancelled")], 9), false);
  assert.equal(pushedOutFull([self, r(8, "workflow_dispatch", null)], 9), false, "a full run still working");
  for (const runs of [undefined, [], [self], [r(8, "schedule", "cancelled")]]) assert.equal(pushedOutFull(runs, 9), false);
});

test("in the place of a full run it stays for every repository, and for gel alone when it cannot tell", () => {
  const other = () => [pr(2, { repo: "chat", url: "https://github.com/o/chat/pull/2", behind: 0, running: 2 })];
  const args = ["--wait", "0", "--wait-for", "gel", "--run", "9", "--full-wait", "1"];
  assert.deepEqual(run(other(), args, [self, r(8, "schedule", "cancelled")]).log, ["merge 2"]);
  assert.deepEqual(run(other(), args, [self, r(8, "schedule", "success")]).log, []);
  const unread = run(other(), args);
  assert.deepEqual(unread.log, []);
  assert.match(unread.out, /not readable/);
});

test("the workflow tells a run after a dogfood run who it is", () => {
  const w = readFileSync(new URL("../.github/workflows/merge-green.yml", import.meta.url), "utf8");
  assert.match(w, /--wait-for "\$WAIT_FOR" --run "\$GITHUB_RUN_ID" --full-wait 30\}/);
});
