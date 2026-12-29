// The runs of 2026-12-29 that the checks of the newest commit did not show (docs/adr/0126).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { GUIDE, jobKey, redWorkflows } from "../lib/red-workflows.mjs";
import { GUIDE_PATHS } from "../lib/merge-green.mjs";
import { counted, inTurn, isCiRepair } from "../lib/red-defaults.mjs";

const NOW = Date.parse("2026-12-29T18:00:00Z");
const run = (over = {}) => ({ id: 1, workflow_id: 7, name: "Model health", event: "schedule", status: "completed", conclusion: "failure", head_sha: "old", created_at: "2026-12-28T17:00:00Z", html_url: "https://github.com/o/r/actions/runs/1", ...over });
const gone = () => { throw Object.assign(new Error("gh failed"), { stderr: "gh: Not Found (HTTP 404)" }); };

/** GitHub as `api(path)`: the runs of one repository, newest first, and what the other addresses answer. */
function github({ runs, flow = { state: "active", path: ".github/workflows/model-health.yml" }, file = {}, pulls = [], commits = {}, jobs = [{ id: 5, name: "models", conclusion: "failure", steps: [{ name: "set up", conclusion: "success" }, { name: "Run check", conclusion: "failure" }] }], annotations = [] }) {
  const asked = [];
  const api = (path) => {
    asked.push(path);
    const p = path.replace("repos/o/r/", "");
    if (p.startsWith("actions/runs?")) return { workflow_runs: runs.filter((r) => r.conclusion === /status=(\w+)/.exec(p)[1]) };
    if (/^actions\/workflows\/\d+$/.test(p)) return flow ?? gone();
    if (p.startsWith("actions/workflows/")) return { workflow_runs: runs };
    if (p.startsWith("actions/runs/")) return { jobs };
    if (p.startsWith("contents/")) return file ?? gone();
    if (p.startsWith("pulls?")) return pulls;
    if (p.startsWith("check-runs/")) return annotations;
    if (p.startsWith("commits?")) { const at = commits[/(?:sha=north-star|path=[^&]+)/.exec(p)[0]]; return at ? [{ commit: { committer: { date: at } } }] : gone(); }
    throw new Error(`not expected: ${path}`);
  };
  return Object.assign(() => redWorkflows(api, { repo: "o/r", branch: "main", head: "new", now: NOW }), { asked });
}

test("a weekly job that failed before the last merge is red, with its job, step and run", () => {
  const [line, ...more] = github({ runs: [run()] })();
  assert.deepEqual(more, []);
  assert.match(line, /^Workflow "Model health" failed in its newest run, on an older commit, .*: job models, step Run check, https:\/\/github\.com\/o\/r\/actions\/runs\/1\. How to repair it: docs\/red-checks\.md of flisk-sh\/gel$/);
  assert.deepEqual(counted([line]), [line], "it makes the repository red");
  const entry = { repo: "o/r", failing: [line] };
  assert.deepEqual(inTurn([entry], new Date(NOW).toISOString()).red, [entry], "and the fixer takes it like a red check");
});

test("a run that timed out is red too", () => assert.equal(github({ runs: [run({ conclusion: "timed_out" })], jobs: [{ id: 5, name: "m", conclusion: "timed_out", steps: [] }] })().length, 1));

test("the newest run decides: one that passed clears it, one that was cancelled or is running says nothing", () => {
  assert.deepEqual(github({ runs: [run({ id: 2, conclusion: "success" }), run()] })(), []);
  assert.deepEqual(github({ runs: [run({ id: 2, conclusion: "success", event: "workflow_dispatch" }), run()] })(), [], "started by hand, and it passed");
  assert.equal(github({ runs: [run({ id: 3, status: "in_progress", conclusion: null }), run({ id: 2, conclusion: "cancelled" }), run()] })().length, 1);
});

test("a run that a person started by hand, or of a pull request, makes nothing red", () => {
  for (const event of ["workflow_dispatch", "pull_request"]) assert.deepEqual(github({ runs: [run({ event })] })(), [], event);
  assert.deepEqual(github({ runs: [run({ id: 2, event: "workflow_dispatch" }), run({ conclusion: "success" }), run({ id: 0 })] })(), []);
});

test("the newest commit's own runs are left to its checks", () => assert.deepEqual(github({ runs: [run({ head_sha: "new" })] })(), []));

test("a workflow that is switched off or whose file is gone is not red", () => {
  assert.deepEqual(github({ runs: [run()], flow: { state: "disabled_manually", path: "x.yml" } })(), []);
  assert.deepEqual(github({ runs: [run()], flow: null })(), []);
  assert.deepEqual(github({ runs: [run()], file: null })(), []);
});

test("after a CI repair merged, the next run has to tell", () => {
  const pulls = (merged_at, title = "fix(ci): try again") => [{ merged_at, title, head: { ref: "claude/x" } }];
  assert.deepEqual(github({ runs: [run()], pulls: pulls("2026-12-29T09:00:00Z") })(), []);
  assert.equal(github({ runs: [run()], pulls: pulls("2026-12-27T09:00:00Z") })().length, 1, "it failed after the repair");
  assert.equal(github({ runs: [run()], pulls: pulls("2026-12-29T09:00:00Z", "feat: more") })().length, 1);
  assert.equal(github({ runs: [run()], pulls: pulls(null) })().length, 1, "closed, not merged");
});

test("Dependabot has one workflow: what a run is about is in its name, and a new config asks for a new run", () => {
  const flow = { state: "active", path: "dynamic/dependabot/dependabot-updates" };
  const bot = (over) => run({ event: "dynamic", name: "npm_and_yarn in /. - Update #12", ...over });
  const runs = [bot({ id: 3, name: "github_actions in /. - Update #14", conclusion: "success" }), bot({ id: 2 }), bot({ id: 1, name: "npm_and_yarn in /. - Update #11" })];
  assert.equal(jobKey(runs[1]), jobKey(runs[2]));
  const lines = github({ runs, flow })();
  assert.equal(lines.length, 1);
  assert.match(lines[0], /^Workflow "npm_and_yarn in \/\." failed/);
  assert.deepEqual(github({ runs, flow, commits: { "path=.github/dependabot.yml": "2026-12-29T10:00:00Z" } })(), []);
});

test("a job that billing stopped is not red", () => {
  const annotations = [{ message: "The job was not started because recent account payments have failed" }];
  assert.deepEqual(github({ runs: [run()], jobs: [{ id: 5, name: "m", conclusion: "failure", steps: [] }], annotations })(), []);
});

test("a north star that was measured and missed is red on purpose; one that published no number is broken", () => {
  const flow = { state: "active", path: ".github/workflows/north-star.yml" };
  assert.deepEqual(github({ runs: [run()], flow, commits: { "sha=north-star": "2026-12-28T17:01:00Z" } })(), []);
  assert.equal(github({ runs: [run()], flow, commits: { "sha=north-star": "2026-12-20T17:01:00Z" } })().length, 1);
  assert.equal(github({ runs: [run()], flow })().length, 1, "it never published one");
});

test("an error that is not a missing page ends it: unread is not green", () => {
  assert.throws(() => redWorkflows(() => { throw new Error("HTTP 502"); }, { repo: "o/r", branch: "main", head: "new", now: NOW }), /502/);
});

test("a quiet repository costs two requests", () => {
  const look = github({ runs: [] });
  look();
  assert.equal(look.asked.length, 2);
});

test("the guide a line names is there, says what the lines start with, and only a person changes it", () => {
  const file = /docs\/\S+\.md/.exec(GUIDE)[0], guide = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
  assert.ok(GUIDE_PATHS.includes(file));
  assert.match(guide, /start with "Workflow"/);
  for (const t of ["claude/", "fix(ci):"]) assert.ok(guide.includes(t), t);
  assert.ok(isCiRepair({ title: "fix(ci): x", head: { ref: "claude/x" } }), "the title it asks for is the one that keeps the line off the list");
});
