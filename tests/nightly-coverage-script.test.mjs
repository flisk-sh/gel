// The script's write path, run for real against a fake `gh`: what it dispatches, files and closes. CI had only ever seen it
// find nothing missed (2026-12-20), so a break in the re-run or the issue would have shown only on the night it mattered.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expectedSince, marker } from "../lib/nightly-coverage.mjs";
import { fileURLToPath } from "node:url";

const SCRIPT = fileURLToPath(new URL("../scripts/nightly-coverage.mjs", import.meta.url));
const GH = `#!/bin/sh
echo "$*" >> "$FAKE_CALLS"
if [ "$1" = "issue" ] && [ "$2" != "list" ] && [ "$2" != "close" ]; then
  for last; do :; done
  if [ -f "$last" ]; then cat "$last" >> "$FAKE_CALLS"; printf '\\n' >> "$FAKE_CALLS"; fi
fi
case "$*" in
  "search code"*) echo '[{"repository":{"nameWithOwner":"o/a"}},{"repository":{"nameWithOwner":"o/b"}}]' ;;
  "run list"*) echo '[{"databaseId":1,"status":"completed"}]' ;;
  "api repos/o/gel/actions/runs/1/jobs"*) echo '{"jobs":[{"name":"mcp-server","id":9,"status":"completed","conclusion":"cancelled","steps":[{"name":"x"}]}]}' ;;
  "api repos/o/gel/actions/jobs/9/logs"*) printf '%s\\n' "$FAKE_JOB_LOG" ;;
  "issue list"*) echo "\${FAKE_ISSUES:-[]}" ;;
  "issue view"*) printf '{"body":"%s"}\n' "$FAKE_BODY" ;;
esac
`;

function run(jobLog, { issues = "[]", args = [], body = "", raw = false } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "gel-fake-gh-"));
  writeFileSync(join(dir, "gh"), GH);
  chmodSync(join(dir, "gh"), 0o755);
  const calls = join(dir, "calls.log");
  writeFileSync(calls, "");
  const r = spawnSync(process.execPath, [SCRIPT, ...args], {
    encoding: "utf8",
    env: { PATH: `${dir}:${process.env.PATH}`, GITHUB_REPOSITORY: "o/gel", FAKE_CALLS: calls, FAKE_JOB_LOG: jobLog, FAKE_ISSUES: issues, FAKE_BODY: body },
  });
  if (!raw) assert.equal(r.status, 0, r.stderr);
  return raw ? { calls: readFileSync(calls, "utf8"), status: r.status } : readFileSync(calls, "utf8");
}
const line = (repo) => `2026-12-21T10:00:00.1Z - ${repo}: not better (0 -> 0), no PR`;

test("a repo the job never got to is run alone and gets an alarm; the one it reached does not", () => {
  const calls = run(`${line("o/a")}\n##[error]The operation was canceled.`);
  assert.match(calls, /workflow run autofix\.yml -R o\/gel -f repo=o\/b -f fixer=mcp-server -f max=1/);
  assert.match(calls, /issue create .*--title GEL autofix stuck: nightly missed mcp-server in o\/b/);
  assert.doesNotMatch(calls, /repo=o\/a/);
});

test("a repo that is reached closes its own open alarm, and nothing is dispatched", () => {
  const open = JSON.stringify([{ number: 5, title: "GEL autofix stuck: nightly missed mcp-server in o/a", url: "u" }]);
  const calls = run(`${line("o/a")}\n${line("o/b")}`, { issues: open });
  assert.match(calls, /issue close 5 /);
  assert.doesNotMatch(calls, /workflow run/);
});

test("a dry run reads and writes nothing", () => {
  const calls = run(`${line("o/a")}`, { args: ["--dry-run"] });
  assert.doesNotMatch(calls, /workflow run|issue create|issue close/);
});

test("a repo already retried 3 times tonight is not dispatched again, and the run goes red", () => {
  const open = JSON.stringify([{ number: 7, title: "GEL autofix stuck: nightly missed mcp-server in o/b", url: "u" }]);
  const r = run(`${line("o/a")}`, { issues: open, body: marker(expectedSince(new Date()), 3), raw: true });
  assert.doesNotMatch(r.calls, /workflow run/);
  assert.notEqual(r.status, 0);
});

test("a repo retried once tonight is retried again, as attempt 2", () => {
  const open = JSON.stringify([{ number: 7, title: "GEL autofix stuck: nightly missed mcp-server in o/b", url: "u" }]);
  const calls = run(`${line("o/a")}`, { issues: open, body: marker(expectedSince(new Date()), 1) });
  assert.match(calls, /workflow run autofix\.yml -R o\/gel -f repo=o\/b/);
  assert.match(calls, /attempt 2 of 3/);
});
