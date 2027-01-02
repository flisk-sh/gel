// One failed deploy in any repository turned "Ensure safe deploy" red in 7 of its 32 runs, so a red run said nothing about the
// job (flisk-sh/gel#592). The script itself runs here against a stub gh: a stuck deploy leaves it green and raises one issue,
// a fault of its own still fails it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { deployAlarms, deployBody, deployState, deployTitle, openDeployAlarms, PRIVATE } from "../lib/deploy-alarm.mjs";
import { sections } from "../lib/needs-you.mjs";

const script = fileURLToPath(new URL("../scripts/safe-deploy.mjs", import.meta.url));
const SHA = "a".repeat(40);
const WORKFLOW = `on:\n  push:\n    branches: [main]\njobs:\n  deploy:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: flisk-sh/.github/actions/safe-deploy@${SHA} # v1.5.0 (+aaaaaaa)\n        env:\n          CLOUDFLARE_API_TOKEN: \${{ secrets.CLOUDFLARE_API_TOKEN }}\n`;

/** repos: name -> { conclusion, deploy (the deploy job's own, else the same), isPrivate, broken }; open: titles of open issues; refuse: an issue command that fails. */
function run({ repos, open = [], refuse = "", args = ["--apply"] }) {
  const dir = mkdtempSync(join(tmpdir(), "safe-deploy-"));
  try {
    const log = join(dir, "calls"), gh = join(dir, "gh");
    const issues = open.map((title, i) => ({ number: i + 1, title, url: `https://github.com/o/gel/issues/${i + 1}` }));
    writeFileSync(gh, `#!${process.execPath}
const args = process.argv.slice(2), a = args.join(" ");
const repos = ${JSON.stringify(repos)}, out = (v) => { process.stdout.write(typeof v === "string" ? v : JSON.stringify(v)); process.exit(0); };
const fail = (why) => { process.stderr.write(why + "\\n"); process.exit(1); };
if (args[0] === "issue") {
  if (args[1] !== "list") { const fs = require("node:fs"), bf = args.indexOf("--body-file"); fs.appendFileSync(${JSON.stringify(log)}, process.env.GH_TOKEN + " " + a + (bf >= 0 ? "\\n" + fs.readFileSync(args[bf + 1], "utf8") : "") + "\\n"); }
  if (args[1] === ${JSON.stringify(refuse)}) fail("HTTP 403: Resource not accessible");
  if (args[1] === "list") out(${JSON.stringify(issues)});
  out("https://github.com/o/gel/issues/9\\n");
}
if (a === "api user") out({ login: "bot", id: 1 });
if (a.startsWith("repo list o ")) out(Object.entries(repos).map(([name, r]) => ({ name, isFork: false, isPrivate: Boolean(r.isPrivate), defaultBranchRef: { name: "main" } })));
if (a.startsWith("api repos/o/.github/commits")) out([{ sha: "${SHA}", commit: { committer: { date: "2026-12-01T00:00:00Z" } } }]);
if (a === "api repos/o/.github/releases/latest") out({ tag_name: "v1.5.0" });
if (args[0] === "pr") out([]);
const name = /^api repos\\/o\\/([^/]+)\\//.exec(a)?.[1], r = repos[name];
if (!r) fail("HTTP 404: Not Found " + a);
if (r.broken) fail("HTTP 502: Bad Gateway");
if (a.includes("/contents/.github/workflows?ref=")) out([{ type: "file", name: "deploy.yml", path: ".github/workflows/deploy.yml" }]);
if (a.includes("/contents/.github/workflows/deploy.yml")) out({ content: ${JSON.stringify(Buffer.from(WORKFLOW).toString("base64"))} });
if (a.includes("/check-runs")) out({ check_runs: [] });
if (a.includes("/actions/workflows/deploy.yml/runs")) out({ workflow_runs: [{ id: 1, conclusion: r.conclusion, html_url: "https://github.com/o/" + name + "/actions/runs/1", head_sha: "h" }] });
if (a.includes("/actions/runs/1/jobs")) out({ jobs: [{ name: "deploy", conclusion: r.deploy ?? r.conclusion }, { name: "mac", conclusion: r.conclusion }] });
fail("HTTP 404: Not Found " + a);
`);
    chmodSync(gh, 0o755);
    const env = { ...process.env, GH_BIN: gh, GH_TOKEN: "app", ISSUES_TOKEN: "own", GEL_PAUSE: "", GEL_BOT_LOGIN: "", GITHUB_RUN_ID: "" };
    const { status, stdout, stderr } = spawnSync(process.execPath, [script, "--org", "o", ...args], { encoding: "utf8", env });
    return { status, out: stdout + stderr, calls: existsSync(log) ? readFileSync(log, "utf8") : "" };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

test("a stuck deploy elsewhere leaves the job green and raises one issue, with the workflow's own token", () => {
  const r = run({ repos: { web: { conclusion: "failure" }, api: { conclusion: "success" } } });
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /stuck o\/web the last deploy failed/);
  assert.match(r.calls, /^own issue create -R o\/gel --title GEL deploy stuck in o\/web: merged code is not live/);
  assert.match(r.calls, /https:\/\/github\.com\/o\/web\/actions\/runs\/1/);
  assert.equal(r.calls.match(/issue (create|edit|close)/g).length, 1);
});

test("the next run updates that issue, and closes it once the deploy passes", () => {
  const open = [deployTitle("o/web")];
  assert.match(run({ repos: { web: { conclusion: "failure" } }, open }).calls, /^own issue edit 1 /);
  const passed = run({ repos: { web: { conclusion: "success" } }, open });
  assert.equal(passed.status, 0, passed.out);
  assert.match(passed.calls, /^own issue close 1 .*The last deploy passed/);
});

test("only the deploy's own job counts: another job's failure raises nothing, and a green run without a deploy closes nothing", () => {
  const open = [deployTitle("o/web")];
  const at = (conclusion, deploy) => run({ repos: { web: { conclusion, deploy } }, open }).calls;
  assert.equal(run({ repos: { web: { conclusion: "failure", deploy: "skipped" } } }).calls, "");
  assert.equal(at("success", "skipped"), "");
  assert.match(at("failure", "success"), /^own issue close 1 .*The last deploy passed/);
});

test("a fault of the job still fails it, and closes no alarm", () => {
  const r = run({ repos: { web: { broken: true }, api: { conclusion: "success" } }, open: [deployTitle("o/web")] });
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /FAIL {2}o\/web HTTP 502/);
  assert.equal(r.calls, "");
});

test("a stuck deploy whose alarm cannot be written or read fails the job, so it is never green and unseen", () => {
  for (const refuse of ["create", "list"]) {
    const r = run({ repos: { web: { conclusion: "failure" } }, refuse });
    assert.equal(r.status, 1, r.out);
    assert.match(r.out, /FAIL .*alarm/);
  }
});

test("a dry run writes no issue", () => {
  const r = run({ repos: { web: { conclusion: "failure" } }, args: [] });
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /would raise the alarm for o\/web/);
  assert.equal(r.calls, "");
});

test("a private repository is not named in the issue", () => {
  const { calls, status } = run({ repos: { hush: { conclusion: "failure", isPrivate: true } } });
  assert.equal(status, 0);
  assert.match(calls, /GEL deploy stuck in a private repository/);
  assert.doesNotMatch(calls, /hush/);
});

const repo = (name, states, extra = {}) => ({ repo: name, isPrivate: false, states, why: states.includes("stuck") ? ["w"] : [], ...extra });
const closed = (seen, open, all = seen) => deployAlarms({ seen, open, all }).close.map((c) => c.repo);

test("an alarm closes on proof only", () => {
  assert.deepEqual([deployState({ conclusion: "failure" }, "w"), deployState({ conclusion: "success" }, ""), deployState({ conclusion: "cancelled" }, ""), deployState(undefined, "")], ["stuck", "passing", "unknown", "unknown"]);
  assert.deepEqual(closed([repo("o/a", ["passing"])], ["o/a"]), ["o/a"]);
  assert.deepEqual(closed([repo("o/a", ["passing", "unknown"])], ["o/a"]), [], "a cancelled or skipped run is not a deploy that passed");
  assert.deepEqual(closed([repo("o/a", ["passing", "stuck"])], ["o/a"]), []);
  assert.deepEqual(closed([repo("o/a", [])], ["o/a"]), ["o/a"], "opted out");
  assert.deepEqual(closed([], ["o/a"], [repo("o/a", [])]), [], "this run could not read it");
  assert.deepEqual(closed([], ["o/a"], null), [], "--only left it out");
  assert.deepEqual(closed([], ["o/a"], [repo("o/b", [])]), ["o/a"], "archived");
});

test("the shared alarm for private repositories closes when every one of them is known to be fine", () => {
  const p = (name, states) => repo(name, states, { isPrivate: true });
  const both = [p("o/a", ["passing"]), p("o/b", ["passing"])];
  assert.deepEqual(closed(both, [PRIVATE]), [PRIVATE]);
  assert.deepEqual(closed(both.slice(0, 1), [PRIVATE], both), []);
  assert.deepEqual(closed([both[0], p("o/b", ["unknown"])], [PRIVATE]), []);
  assert.match(deployAlarms({ seen: [p("o/a", ["stuck"]), p("o/b", ["stuck"])], open: [], all: null }).raise[0].why[0], /in 2 private repositories/);
});

test("a repository whose name starts like another keeps its own alarm, and the morning list shows it", () => {
  const titles = [deployTitle("o/code-x"), deployTitle(PRIVATE), "GEL deploy stuck in general"];
  assert.deepEqual(openDeployAlarms(() => JSON.stringify(titles.map((title) => ({ title }))), "o/gel"), ["o/code-x", PRIVATE]);
  assert.ok(!deployTitle("o/code-x").startsWith(deployTitle("o/code")));
  const issue = (number, title) => ({ repo: "o/gel", number, title, url: `u${number}`, createdAt: "2026-12-24T00:00:00Z", labels: [] });
  const { alarms } = sections({ prs: [], issues: [issue(1, deployTitle("o/a")), issue(2, deployTitle("o/b"))], home: "o/gel" });
  assert.deepEqual(alarms.map((a) => [a.cause, a.list.length]), [["GEL deploy stuck", 2]]);
  assert.match(deployBody("o/a", ["w"], "https://x/1"), /\[this run\]\(https:\/\/x\/1\)/);
});

test("the workflow may write issues, with its own token", () => {
  const w = readFileSync(new URL("../.github/workflows/safe-deploy.yml", import.meta.url), "utf8");
  assert.match(w, /issues: write/);
  assert.match(w, /ISSUES_TOKEN: \$\{\{ github\.token \}\}/);
});
