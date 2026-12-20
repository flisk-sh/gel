import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stuckReasons, stuckTitle, revertTitle, raise, resolve, findIssue, createIssue } from "../lib/stuck.mjs";

test("a fix is stuck on errors to clear, not on lines the fixer chose to leave", () => {
  assert.deepEqual(stuckReasons({ unresolved: [
    { file: "src/mcp.js", line: 10, why: 'tool "list_sites": inference returned HTTP 429' },
    { file: "bench/mcp-probe.json", line: 0, why: "probe failed: fetch failed" },
    { file: "a.sh", line: 3, why: "two tests on one line, not safe to rewrite" },
  ] }), ['`src/mcp.js:10` tool "list_sites": inference returned HTTP 429', "`bench/mcp-probe.json:0` probe failed: fetch failed"]);
  assert.deepEqual(stuckReasons({ unresolved: [{ file: "a", line: 1, why: "no model key (FLISK_INFERENCE_KEY or ANTHROPIC_API_KEY)" }] }).length, 1);
  assert.deepEqual(stuckReasons({ error: "boom\nstack" }), ["boom"]);
  assert.deepEqual(stuckReasons({}), []);
});

test("an mcp-server finding with no fix raises the alarm", () => {
  const report = { fixer: "mcp-server", better: false, after: { "mcp-server": 1 }, unresolved: [] };
  assert.match(stuckReasons(report)[0], /^1 mcp-server finding\(s\) left/);
  assert.deepEqual(stuckReasons({ ...report, after: { "mcp-server": 0 } }), []);
  assert.deepEqual(stuckReasons({ ...report, better: true }), []);
});

// a fake `gh` over a list of issues
function fakeGh(issues = []) {
  const calls = [];
  const gh = (a) => {
    calls.push(a);
    if (a[1] === "list") return JSON.stringify(issues.filter((i) => i.open));
    if (a[1] === "create") { const n = issues.length + 1; issues.push({ number: n, title: a[a.indexOf("--title") + 1], url: `https://github.com/flisk-sh/gel/issues/${n}`, open: true }); return `https://github.com/flisk-sh/gel/issues/${n}\n`; }
    if (a[1] === "close") { issues.find((i) => i.number === Number(a[2])).open = false; return ""; }
    return "";
  };
  return { gh, calls, issues };
}

test("the alarm opens once, is updated on the next run, and closes itself", () => {
  const f = fakeGh();
  const title = stuckTitle("mcp-server", "flisk-sh/analytics");
  assert.equal(raise(f.gh, "flisk-sh/gel", title, "429"), "https://github.com/flisk-sh/gel/issues/1");
  assert.equal(raise(f.gh, "flisk-sh/gel", title, "429 again"), "https://github.com/flisk-sh/gel/issues/1");
  assert.equal(f.issues.length, 1, "a second run edits the issue, it does not open another");
  assert.ok(f.calls.some((c) => c[1] === "edit" && c.includes("429 again")));
  assert.equal(resolve(f.gh, "flisk-sh/gel", title, "fixed"), true);
  assert.equal(resolve(f.gh, "flisk-sh/gel", title, "fixed"), false, "nothing open: nothing to close");
  assert.equal(findIssue(f.gh, "flisk-sh/gel", title), null);
});

test("a revert in one repo does not block another whose name starts the same", () => {
  const f = fakeGh([{ number: 1, title: `${revertTitle("flisk-sh/pin-check-v2")}: initialize`, url: "u", open: true }]);
  assert.equal(findIssue(f.gh, "flisk-sh/gel", revertTitle("flisk-sh/pin-check-v2")).number, 1);
  assert.equal(findIssue(f.gh, "flisk-sh/gel", `${revertTitle("flisk-sh/pin-check")}:`), null);
});

test("every autofix job may write issues, and the alarms use the workflow token", () => {
  const w = readFileSync(new URL("../.github/workflows/autofix.yml", import.meta.url), "utf8");
  const jobs = w.split("\njobs:\n")[1].split(/\n  (?=[a-z-]+:\n)/);
  assert.ok(jobs.length >= 5);
  for (const j of jobs) {
    assert.match(j, /permissions: \{ contents: read, issues: write(, actions: write)? \}/, j.split("\n")[0]);
    assert.match(j, /ISSUES_TOKEN: \$\{\{ github\.token \}\}/, j.split("\n")[0]);
  }
});

test("createIssue posts the title and body with the token, and fails loudly on an error", async () => {
  let seen;
  const fetchFn = async (url, init) => { seen = { url, init }; return new Response(JSON.stringify({ html_url: "https://github.com/flisk-sh/gel/issues/9" }), { status: 201 }); };
  assert.equal(await createIssue({ home: "flisk-sh/gel", title: "t", body: "b", token: "tok", fetchFn }), "https://github.com/flisk-sh/gel/issues/9");
  assert.equal(seen.url, "https://api.github.com/repos/flisk-sh/gel/issues");
  assert.equal(seen.init.headers.authorization, "Bearer tok");
  assert.deepEqual(JSON.parse(seen.init.body), { title: "t", body: "b" });
  await assert.rejects(createIssue({ home: "flisk-sh/gel", title: "t", body: "b", token: "x", fetchFn: async () => new Response("", { status: 403 }) }), /answered 403/);
});

test("code a guard quotes is not read as an error (flisk-sh/gel#323)", () => {
  const why = `needs-approval: sends-data "curl -fsS --max-time "\${SHUNT_TIMEOUT:-1". Fix: keep the data on the user's machine, or ask the directory for a person's approval`;
  assert.deepEqual(stuckReasons({ unresolved: [{ file: "plugins/shunt/scripts/lib/backend.sh", line: 28, why }] }), []);
  assert.equal(stuckReasons({ unresolved: [{ file: "a", line: 1, why: "the request timed out" }] }).length, 1);
  assert.equal(stuckReasons({ unresolved: [{ file: "a", line: 1, why: "inference returned HTTP 429" }] }).length, 1);
});
