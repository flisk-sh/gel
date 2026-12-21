import { test } from "node:test";
import assert from "node:assert/strict";
import { startupFailures, alarmTitle, alarmBody } from "../lib/startup-failure.mjs";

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
