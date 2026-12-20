// The script's write path, run for real against a fake `gh`: what it dispatches, files and closes. CI had only ever seen it
// find nothing missed (2026-12-20), so a break in the re-run or the issue would have shown only on the night it mattered.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const SCRIPT = new URL("../scripts/nightly-coverage.mjs", import.meta.url).pathname;
const GH = `#!/bin/sh
echo "$*" >> "$FAKE_CALLS"
case "$*" in
  "search code"*) echo '[{"repository":{"nameWithOwner":"o/a"}},{"repository":{"nameWithOwner":"o/b"}}]' ;;
  "run list"*) echo '[{"databaseId":1,"status":"completed"}]' ;;
  "api repos/o/gel/actions/runs/1/jobs"*) echo '{"jobs":[{"name":"mcp-server","id":9,"status":"completed","conclusion":"cancelled","steps":[{"name":"x"}]}]}' ;;
  "api repos/o/gel/actions/jobs/9/logs"*) printf '%s\\n' "$FAKE_JOB_LOG" ;;
  "issue list"*) echo "\${FAKE_ISSUES:-[]}" ;;
  "issue view"*) echo '{"body":""}' ;;
esac
`;

function run(jobLog, { issues = "[]", args = [] } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "gel-fake-gh-"));
  writeFileSync(join(dir, "gh"), GH);
  chmodSync(join(dir, "gh"), 0o755);
  const calls = join(dir, "calls.log");
  writeFileSync(calls, "");
  const r = spawnSync(process.execPath, [SCRIPT, ...args], {
    encoding: "utf8",
    env: { PATH: `${dir}:${process.env.PATH}`, GITHUB_REPOSITORY: "o/gel", FAKE_CALLS: calls, FAKE_JOB_LOG: jobLog, FAKE_ISSUES: issues },
  });
  assert.equal(r.status, 0, r.stderr);
  return readFileSync(calls, "utf8");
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
