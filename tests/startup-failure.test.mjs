import { test } from "node:test";
import assert from "node:assert/strict";
import { startupFailures, startsAgain, alarmTitle, alarmBody } from "../lib/startup-failure.mjs";

const NOW = Date.parse("2026-12-21T12:00:00Z");
const run = (over) => ({ name: "Contributor merged", path: ".github/workflows/contributor-merged.yml", event: "pull_request_target", conclusion: "startup_failure", created_at: "2026-12-21T07:00:00Z", html_url: "https://github.com/flisk-sh/x/actions/runs/1", ...over });

test("a startup failure inside the window is reported", () => {
  const g = startupFailures([run()], { now: NOW });
  assert.equal(g.length, 1);
  assert.equal(g[0].count, 1);
});

test("runs of one workflow are grouped, and the newest is kept", () => {
  const g = startupFailures([run({ created_at: "2026-12-21T01:00:00Z", html_url: "old" }), run({ created_at: "2026-12-21T09:00:00Z", html_url: "new" })], { now: NOW });
  assert.equal(g.length, 1);
  assert.equal(g[0].count, 2);
  assert.equal(g[0].latest.html_url, "new");
});

test("an ordinary failure, a success and an old startup failure are not reported", () => {
  const runs = [run({ conclusion: "failure" }), run({ conclusion: "success" }), run({ created_at: "2026-12-10T00:00:00Z" })];
  assert.deepEqual(startupFailures(runs, { now: NOW }), []);
});

test("no runs at all is fine", () => {
  assert.deepEqual(startupFailures(undefined, { now: NOW }), []);
});

test("the alarm names the repo, the workflow and the newest run", () => {
  const body = alarmBody("flisk-sh/x", startupFailures([run()], { now: NOW }));
  assert.equal(alarmTitle("flisk-sh/x"), "GEL workflow startup failure in flisk-sh/x");
  assert.match(body, /contributor-merged\.yml/);
  assert.match(body, /actions\/runs\/1/);
});

test("a workflow that starts again on the same event is no alarm, anything less still is", () => {
  const [g] = startupFailures([run()], { now: NOW });
  const later = (over) => run({ conclusion: "skipped", created_at: "2026-12-21T09:00:00Z", ...over });
  assert.equal(startsAgain(g, [run(), later()]), true, "skipped by its own condition: GitHub did start it");
  assert.equal(startsAgain(g, [run()]), false, "nothing ran since");
  assert.equal(startsAgain(g, [later({ event: "workflow_dispatch" })]), false, "a manual run passes where pull_request_target is refused");
  assert.equal(startsAgain(g, [later({ conclusion: null })]), false, "not finished yet");
  assert.equal(startsAgain(g, [later({ created_at: "2026-12-21T06:00:00Z" })]), false, "older than the failure");
  assert.equal(startsAgain(g, [later(), run({ created_at: "2026-12-21T10:00:00Z" })]), false, "refused again since");
  assert.equal(startsAgain(g, undefined), false);
});
