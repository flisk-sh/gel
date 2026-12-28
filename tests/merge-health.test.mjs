// The watch over the merge job (docs/adr/0052). The first half replays a dead timer and a hung run minute by minute, with a GitHub
// that has one slot and one place in line; the second runs the script against a fake gh.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { SETTLE_MS } from "../lib/merge-green.mjs";
import { BEAT, MERGE, TITLE, body, judge, readySince, readyUrls } from "../lib/merge-health.mjs";
import { sections } from "../lib/needs-you.mjs";

const T0 = Date.parse("2026-12-25T00:00:00Z");
const iso = (min) => new Date(T0 + min * 60_000).toISOString();

/**
 * One slot, one place in line, a newer run cancels the one in line: what GitHub does with the group merge-green. The watch looks every
 * `every` minutes. A run takes `takes` minutes unless it hangs; a hung one ignores a normal cancel when `deaf`. The timer is dead:
 * nothing but the watch starts a run. Returns when a pull request that is green from the start was merged, and what was done.
 */
function simulate({ first, every = 15, until = 240, takes = 5, deaf = false, startsWork = true }) {
  let id = 1, merged = null;
  const runs = [], done = [], alarms = [];
  const add = (min, over = {}) => {
    for (const r of runs) if (r.status === "pending") Object.assign(r, { status: "completed", conclusion: "cancelled", updated_at: iso(min) });
    runs.unshift({ id: id++, event: "workflow_dispatch", status: "pending", conclusion: null, created_at: iso(min), updated_at: iso(min), since: null, hangs: false, ...over });
  };
  const beats = [{ id: 1, status: "completed", conclusion: "success", created_at: iso(-60) }];
  first?.(add);
  for (let min = 0; min <= until; min++) {
    const slot = runs.find((r) => r.status === "in_progress");
    if (slot && !slot.hangs && T0 + min * 60_000 - Date.parse(slot.since) >= takes * 60_000) { Object.assign(slot, { status: "completed", conclusion: "success", updated_at: iso(min) }); merged ??= min; }
    if (!runs.some((r) => r.status === "in_progress")) { const next = runs.find((r) => r.status === "pending"); if (next) Object.assign(next, { status: "in_progress", since: iso(min) }); }
    if (min % every) continue;
    const v = judge({ runs, beats, ready: merged === null ? [{ url: "https://github.com/o/a/pull/1", since: iso(0) }] : [], now: T0 + min * 60_000 });
    for (const c of v.cancel) { done.push([min, c.force ? "force" : "cancel"]); if (!deaf || c.force) Object.assign(runs.find((r) => r.id === c.id), { status: "completed", conclusion: "cancelled", since: null, updated_at: iso(min) }); }
    for (const s of v.start) { done.push([min, s.file]); if (startsWork && s.file === MERGE) add(min); if (s.file === BEAT) beats.unshift({ id: min, status: "waiting", conclusion: null, created_at: iso(min) }); }
    if (v.alarm.length) alarms.push(min);
  }
  return { merged, done, alarms };
}

test("a dead timer: the watch starts the job and the heartbeat, and the pull request merges", () => {
  const { merged, done } = simulate({});
  assert.deepEqual(done.slice(0, 2), [[0, MERGE], [0, BEAT]]);
  assert.ok(merged <= 10, `merged after ${merged} minutes`);
  assert.equal(done.filter(([, f]) => f === BEAT).length, 1, "a heartbeat that waits is left alone");
});

test("a hung run loses the slot, and the one in line gets it", () => {
  const { merged, done } = simulate({ first: (add) => { add(0, { hangs: true, status: "in_progress", since: iso(0) }); add(1); } });
  assert.deepEqual(done.filter(([, f]) => f !== BEAT)[0], [45, "cancel"]);
  assert.ok(merged <= 55, `merged after ${merged} minutes`);
});

test("a hung run with nobody in line: the watch also starts the next one", () => {
  const { merged, done } = simulate({ first: (add) => add(0, { hangs: true, status: "in_progress", since: iso(0) }) });
  assert.deepEqual(done.filter(([, f]) => f !== BEAT).slice(0, 2), [[45, "cancel"], [45, MERGE]]);
  assert.ok(merged <= 55, `merged after ${merged} minutes`);
});

test("a hung run that ignores a cancel is ended by force", () => {
  const { merged, done } = simulate({ deaf: true, first: (add) => add(0, { hangs: true, status: "in_progress", since: iso(0) }) });
  assert.deepEqual(done.filter(([, f]) => ["cancel", "force"].includes(f)), [[45, "cancel"], [60, "force"]]);
  assert.ok(merged <= 70, `merged after ${merged} minutes`);
});

test("when starting it does not help, there is an alarm, and it ends once a run finished well", () => {
  assert.deepEqual(simulate({ startsWork: false, until: 120 }).alarms, [0, 15, 30, 45, 60, 75, 90, 105, 120]);
  const { merged, alarms } = simulate({});
  assert.ok(alarms.every((m) => m <= merged), `${alarms}`);
});

const now = T0;
const run = (over) => ({ id: 1, event: "schedule", status: "completed", conclusion: "success", created_at: iso(-20), updated_at: iso(-15), since: null, ...over });
const held = [{ status: "waiting", created_at: iso(-10) }];

test("a job that works is left alone", () => {
  const quiet = { cancel: [], start: [], alarm: [] };
  assert.deepEqual(judge({ runs: [run()], beats: held, now }), quiet);
  // at work for 30 minutes, which is what a full run does, with another in line and a pull request that waits
  const busy = [run({ id: 3, status: "pending", conclusion: null }), run({ id: 2, status: "in_progress", conclusion: null, since: iso(-30) }), run({ created_at: iso(-60), updated_at: iso(-31) })];
  assert.deepEqual(judge({ runs: busy, beats: held, ready: [{ url: "u", since: iso(-40) }], now }), quiet);
});

test("cancelled runs and runs for gel alone do not count as the last full run", () => {
  const noise = [run({ id: 3, conclusion: "cancelled", created_at: iso(-2) }), run({ id: 2, event: "workflow_run", created_at: iso(-5) })];
  assert.deepEqual(judge({ runs: [...noise, run({ created_at: iso(-40) })], beats: held, now }).start.map((s) => s.file), [MERGE]);
  assert.deepEqual(judge({ runs: [...noise, run({ created_at: iso(-30) })], beats: held, now }).start, []);
});

test("a pull request that waits 30 minutes gets a run, and an alarm after 60", () => {
  const ask = (min) => judge({ runs: [run()], beats: held, ready: [{ url: "https://github.com/o/a/pull/1", since: iso(-min) }], now });
  assert.deepEqual([ask(29).start.length, ask(31).start.length], [0, 1]);
  assert.deepEqual([ask(59).alarm.length, ask(61).alarm.length], [0, 1]);
});

test("a heartbeat that just ran is not started again, so a missing wait timer makes no loop", () => {
  const beats = [{ status: "completed", created_at: iso(-20) }];
  assert.deepEqual(judge({ runs: [run()], beats, now }).start, []);
  assert.deepEqual(judge({ runs: [run()], beats: [{ status: "completed", created_at: iso(-26) }], now }).start.map((s) => s.file), [BEAT]);
});

test("ready is what the merge job would take, since the last thing that held it", () => {
  assert.deepEqual(readyUrls("merge https://github.com/o/a/pull/1 every check passed\nupdate https://github.com/o/gel/pull/2 green, but 1 commit behind\nskip  https://github.com/o/a/pull/3 draft\nwait  https://github.com/o/a/pull/4 checks running\n"), ["https://github.com/o/a/pull/1", "https://github.com/o/gel/pull/2"]);
  const pr = { createdAt: iso(-90), pushedAt: iso(-80), checks: [{ completed_at: iso(-75) }, { completed_at: null }], settleMs: SETTLE_MS };
  assert.equal(readySince(pr), iso(-70), "10 minutes after the push");
  assert.equal(readySince({ ...pr, checks: [{ completed_at: iso(-50) }] }), iso(-50));
  // gel#641 was green long before it left draft
  assert.equal(readySince({ ...pr, timeline: [{ event: "ready_for_review", created_at: iso(-5) }, { event: "commented", created_at: iso(-1) }] }), iso(-5));
});

test("the alarm is on the owner's morning list", () => {
  const issue = { repo: "o/gel", title: TITLE, labels: [], createdAt: iso(0) };
  assert.equal(sections({ prs: [], issues: [issue], home: "o/gel" }).alarms.length, 1);
  assert.match(body({ alarm: ["x"], did: [], now }), /closes itself/);
});

// ---- the script

const script = fileURLToPath(new URL("../scripts/merge-health.mjs", import.meta.url));
const fakeGh = (log, s) => `#!${process.execPath}
const s = ${JSON.stringify(s)}, a = process.argv.slice(2), out = (v) => console.log(JSON.stringify(v));
const path = a.find((x) => x.startsWith("repos/")) ?? "";
const ago = (min) => new Date(Date.now() - min * 60000).toISOString();
if (a.includes("POST") || a[0] === "workflow" || (a[0] === "issue" && a[1] !== "list")) {
  require("node:fs").appendFileSync(${JSON.stringify(log)}, a.slice(0, a[0] === "issue" ? 3 : 9).join(" ") + "\\n");
  if (s.refuses) { console.error("HTTP 403"); process.exit(1); }
  console.log("https://github.com/o/gel/issues/9");
} else if (a[0] === "issue") out(s.issue ? [{ number: 9, title: ${JSON.stringify(TITLE)}, url: "u" }] : []);
else if (a[0] === "search") { if (s.noSearch) { console.error("HTTP 403"); process.exit(1); } out(a.includes("--created") ? [{ url: "https://github.com/o/a/pull/1", repository: { name: "a" } }] : []); }
else if (a[0] === "pr") out({ url: a[2], state: "OPEN", createdAt: ago(200), isDraft: false, labels: [], isCrossRepository: false, headRefName: "claude/x", headRefOid: "abc", baseRefName: "main", reviewDecision: "", reviews: [], mergeable: "MERGEABLE", commits: [{ committedDate: ago(200), authors: [] }], author: { login: "odykyi" }, title: "t", body: "", files: [] });
else if (a[1] === "graphql") out({ data: { repository: { pullRequest: { reviewThreads: { pageInfo: { hasNextPage: false }, nodes: [] } } }, search: { pageInfo: { hasNextPage: false }, nodes: [] } } });
else if (path.includes("merge-green.yml/runs")) out({ workflow_runs: s.runs.map((r) => ({ ...r, created_at: ago(r.min), updated_at: ago(r.min) })) });
else if (path.includes("heartbeat.yml/runs")) out({ workflow_runs: [{ id: 1, status: "waiting", created_at: ago(5) }] });
else if (path.endsWith("/jobs")) out({ jobs: [{ created_at: ago(s.slot), started_at: ago(s.slot) }] });
else if (path.includes("/actions/workflows/")) out({ state: s.state ?? "active" });
else if (path.includes("/activity")) out([{ activity_type: "branch_creation", after: "abc", actor: { login: "odykyi" } }]);
else if (path.includes("/timeline")) out([[]]);
else if (path.includes("check-runs")) out({ total_count: 1, check_runs: [{ id: 1, name: "test", status: "completed", conclusion: "success", started_at: ago(s.green), completed_at: ago(s.green) }] });
else if (path.includes("/status")) out({ statuses: [] });
else if (/\\/pulls\\/\\d+$/.test(path)) out({ created_at: ago(200), head: { sha: "abc", ref: "claude/x" } });
else if (path.includes("/commits/")) out({ commit: { committer: { date: ago(200) } } });
else out({ default_branch: "main", private: false, login: "gel", id: 1 });
`;

const watch = (state, args = ["--apply"]) => {
  const dir = mkdtempSync(join(tmpdir(), "merge-health-"));
  try {
    const gh = join(dir, "gh"), log = join(dir, "log");
    writeFileSync(gh, fakeGh(log, state));
    writeFileSync(log, "");
    chmodSync(gh, 0o755);
    let out, code = 0;
    try { out = execFileSync(process.execPath, [script, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], env: { ...process.env, GH_BIN: gh, GEL_PAUSE: state.pause ?? "", GEL_BOT_LOGIN: "", GITHUB_REPOSITORY: "o/gel" } }); } catch (e) { out = e.stdout; code = e.status; }
    return { out, code, log: readFileSync(log, "utf8").split("\n").filter(Boolean) };
  } finally { rmSync(dir, { recursive: true, force: true }); }
};
const ok = (min) => ({ id: 1, event: "schedule", status: "completed", conclusion: "success", min });
const hung = { id: 7, event: "workflow_dispatch", status: "in_progress", conclusion: null, min: 50 };
const START = "workflow run merge-green.yml --repo o/gel";

test("the script ends the hung run, starts the next one, and a dry run or GEL_PAUSE does neither", () => {
  const state = { runs: [hung, ok(60)], slot: 45, green: 20 };
  const { out, code, log } = watch(state);
  assert.deepEqual(log, ["api -X POST repos/o/gel/actions/runs/7/cancel", START], out);
  assert.equal(code, 0);
  assert.deepEqual(watch({ ...state, slot: 56 }).log[0], "api -X POST repos/o/gel/actions/runs/7/force-cancel");
  assert.deepEqual(watch(state, []).log, []);
  assert.deepEqual(watch({ ...state, pause: "1" }).log, []);
});

test("a pull request that waits too long starts the job and raises one alarm, which closes later", () => {
  assert.deepEqual(watch({ runs: [ok(10)], green: 70 }).log, [START, "issue create -R"]);
  assert.deepEqual(watch({ runs: [ok(10)], green: 70, issue: true }).log, [START, "issue edit 9"]);
  assert.deepEqual(watch({ runs: [ok(10)], green: 5, issue: true }).log, ["issue close 9"]);
});

test("a start that fails is an alarm, and so is a workflow someone turned off", () => {
  const refused = watch({ runs: [ok(40)], green: 5, refuses: true });
  assert.match(refused.out, /alarm GEL could not do this: start merge-green\.yml/);
  const off = watch({ runs: [ok(40)], green: 5, state: "disabled_manually" });
  assert.deepEqual(off.log, ["issue create -R"]);
  assert.match(off.out, /turned off/);
});

test("without the list of pull requests the job is still watched, the alarm stays open and the run is red", () => {
  const { log, code } = watch({ runs: [hung, ok(60)], slot: 45, green: 5, noSearch: true, issue: true });
  assert.deepEqual(log, ["api -X POST repos/o/gel/actions/runs/7/cancel", START]);
  assert.equal(code, 1);
});

test("a gh call that hangs ends by itself instead of holding the merge job", () => {
  const dir = mkdtempSync(join(tmpdir(), "gh-hangs-"));
  try {
    const gh = join(dir, "gh");
    writeFileSync(gh, `#!${process.execPath}\nsetTimeout(() => {}, 60000);\n`);
    chmodSync(gh, 0o755);
    const began = Date.now();
    assert.throws(() => execFileSync(process.execPath, [fileURLToPath(new URL("../scripts/merge-green.mjs", import.meta.url)), "--org", "o"], { stdio: "ignore", timeout: 30_000, env: { ...process.env, GH_BIN: gh, GEL_PAUSE: "", GEL_GH_TIMEOUT_MS: "300" } }), (e) => e.status === 1);
    assert.ok(Date.now() - began < 20_000);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("the watch runs outside the merge job, with the rights it needs", () => {
  const w = readFileSync(new URL("../.github/workflows/schedule-watchdog.yml", import.meta.url), "utf8");
  const job = w.split(/^ {2}merge-job:$/m)[1];
  for (const want of [/actions: write/, /issues: write/, /node scripts\/merge-health\.mjs/, /timeout-minutes/]) assert.match(job, want);
});
