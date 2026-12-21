import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { addConfig, callerProblem, callerWorkflow, engineRefs, isAppFile, planPilot, readPilots, sendsEvent, CALLER, CONFIG, GEL_CI } from "../lib/endowment-rollout.mjs";
import { run as endowment } from "../guards/endowment/index.mjs";
import { run as permissions } from "../guards/workflow-permissions/index.mjs";
import { run as timeouts } from "../guards/workflow-timeouts/index.mjs";
import { run as pinned } from "../guards/pinned-actions/index.mjs";
import { run as sharedCi } from "../guards/shared-ci/index.mjs";

const at = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url));
const text = (p) => readFileSync(at(p), "utf8");
const pilots = readPilots(text("docs/endowment/pilots.json"));
const chat = pilots[0];
const REF = "a".repeat(40);
const reusable = text(".github/workflows/endowment.yml");
const gelYml = `jobs:\n  gel:\n    uses: flisk-sh/gel/.github/workflows/gel.yml@${"b".repeat(40)} # v1.17.0\n    with: { gel_ref: ${REF} }\n`;
const chatCfg = JSON.stringify({ mode: "block", status: "active", guards: { "secret-scan": "block" } });

// A repo that is ready; a test changes one thing and sees what the job does about it.
function world(change = {}) {
  const w = {
    files: { [CONFIG]: chatCfg, [GEL_CI]: gelYml, "web/src/owned.js": "flisk?.('owned');", "src/page.js": "// page" },
    gel: { "lib/guards.mjs": 'export const GUARD_NAMES = ["secret-scan", "endowment"];', [CALLER]: reusable },
    prs: [], archived: false, secret: true, live: true, ...change,
  };
  // what the default branch held one window ago: the same files, unless a test says otherwise (null: no commit that old)
  const past = w.past === undefined ? w.files : w.past;
  const io = {
    info: () => ({ base: "main", archived: w.archived }),
    read: (repo, path, ref) => (repo === "flisk-sh/gel" ? w.gel : ref === "past" ? past : w.files)[path] ?? null,
    prs: () => w.prs,
    tree: (repo, ref) => Object.entries(ref === "past" ? past : w.files).map(([path, s]) => ({ path, size: s.length })),
    commitBefore: (repo, branch, date) => { w.asked?.push([branch, date]); return past === null ? null : "past"; },
    hasSecret: () => w.secret,
    endpointLive: async () => w.live,
    version: () => "v1.18.0",
  };
  return io;
}
const plan = (change, pilot = chat) => planPilot(pilot, world(change));
const ready = () => ({ [CONFIG]: chatCfg, [GEL_CI]: gelYml, "web/src/owned.js": "flisk?.('owned');" });

test("the first pilot is chat.flisk.si, measured from Flisk Analytics with the repo's key", () => {
  assert.equal(chat.repo, "flisk-sh/chat");
  assert.equal(chat.measure_secret, "FLISK_ANALYTICS_KEY");
  assert.equal(chat.endowment.url, "https://analytics.flisk.si/api/endowment?site=chat.flisk.si&event=owned&days=30");
});

test("every pilot's block passes the guard once it has a measurement", () => {
  for (const p of pilots) {
    const result = JSON.stringify({ measuredAt: new Date().toISOString(), entries: [{ event: "owned", days: 30, visitors: 100, endowed: 50 }] });
    const res = endowment({ cfg: { endowment: p.endowment }, files: ["docs/endowment.json"], read: () => result });
    assert.deepEqual(res.findings, [], p.repo);
  }
});

test("a pilot the job must not act on is refused", () => {
  const one = (p) => () => readPilots(JSON.stringify({ pilots: [p] }));
  const good = { repo: "flisk-sh/x", measure_secret: "KEY", endowment: { owned: "a thing they made", given_at: "on the first run", url: "https://a.test/api/endowment?site=x" } };
  assert.equal(one(good)().length, 1);
  assert.throws(one({ ...good, repo: "other/x" }), /repo must be/);
  assert.throws(one({ ...good, repo: "flisk-sh/secrets" }), /merged by a person/);
  assert.throws(one({ ...good, measure_secret: "KEY }}\n run: x" }), /secret name/);
  assert.throws(one({ ...good, measure_secret: undefined }), /only its owner/);
  assert.throws(one({ ...good, endowment: { ...good.endowment, url: "http://a.test/x" } }), /https/);
  assert.throws(one({ ...good, endowment: { ...good.endowment, measure: "node m.mjs" } }), /exactly one/);
  assert.throws(one({ ...good, endowment: { ...good.endowment, owned: "a thing" } }), /3 words/);
});

test("the engine is gel_ref or the action pin, never the pin of the reusable workflow alone", () => {
  assert.deepEqual(engineRefs(gelYml), [REF]);
  assert.deepEqual(engineRefs(`- uses: flisk-sh/gel@${REF} # v1`), [REF]);
  assert.deepEqual(engineRefs(`uses: flisk-sh/gel/.github/workflows/gel.yml@${REF}`), []);
  assert.deepEqual(engineRefs(`# gel_ref: ${REF}\nwith: { gel_ref: v1 }`), []);
});

test("the event counts only when shipped code sends it", () => {
  for (const s of ["window.flisk('owned');", 'flisk?.("owned")', "window.flisk&&window.flisk('owned')", '<button data-flisk-event="owned">', "`flisk(\\'owned\\')`"]) assert.ok(sendsEvent(s, "owned"), s);
  for (const s of ["flisk('shared')", "const owned = 'owned'", "flisk('owned-by-me')"]) assert.ok(!sendsEvent(s, "owned"), s);
  assert.ok(isAppFile("web/src/owned.js"));
  for (const p of ["test/owned.test.js", "docs/a.html", "scripts/m.mjs", "src/app.generated.js", "web/x.min.js", "README.md"]) assert.ok(!isAppFile(p), p);
});

test("the caller fits gel's own reusable workflow, so GitHub accepts it", () => {
  assert.equal(callerProblem(reusable, callerWorkflow(chat, REF)), null);
  assert.equal(callerProblem(reusable, callerWorkflow({ endowment: { measure: "node m.mjs" } }, REF)), null);
  const needs = "on:\n  workflow_call:\n    inputs:\n      url:\n        required: true\n      gel_ref:\n        type: string\n    secrets:\n      measure_secret:\n        required: false\n";
  assert.match(callerProblem(needs, callerWorkflow(chat, REF)), /requires the input "url"/);
  assert.match(callerProblem("on:\n  workflow_call:\n    inputs:\n      gel_ref:\n        type: string\n", callerWorkflow(chat, REF)), /takes no secret "measure_secret"/);
  assert.match(callerProblem("on:\n  push:\n", callerWorkflow(chat, REF)), /not a reusable workflow/);
});

test("the caller is weekly, pinned to the repo's gel commit, and hands over only the key", () => {
  const out = callerWorkflow(chat, REF, "v1.18.0");
  assert.match(out, /uses: flisk-sh\/gel\/\.github\/workflows\/endowment\.yml@a{40} # v1\.18\.0 \(\+aaaaaaa\)\n {4}with:\n {6}gel_ref: a{40}\n {4}secrets:\n {6}measure_secret: \$\{\{ secrets\.FLISK_ANALYTICS_KEY \}\}\n$/);
  assert.match(out, /cron: "41 5 \* \* 1"/);
  // a run on push would put a red check on a merge commit whenever a minimum is missed
  assert.doesNotMatch(out, /^ {2}(push|pull_request):/m);
  assert.throws(() => callerWorkflow(chat, "main"), /full commit SHA/);
});

test("the pull request cannot turn the repo's CI red: the guard reports and the workflow passes the blocking guards", async () => {
  const p = await plan();
  const cfg = JSON.parse(p.files.find((f) => f.path === CONFIG).content);
  assert.equal(cfg.guards.endowment, "report");
  assert.equal(cfg.guards["secret-scan"], "block");
  assert.equal(cfg.mode, "block");
  const caller = p.files.find((f) => f.path === CALLER).content;
  const args = { files: [CALLER], read: () => caller, ctx: { repo: chat.repo }, cfg };
  for (const [name, guard] of [["permissions", permissions], ["timeouts", timeouts], ["pinned", pinned], ["shared-ci", sharedCi]]) {
    assert.deepEqual((await guard(args)).findings, [], name);
  }
});

test("a level the repo turned off stays off, a level that would block becomes report", () => {
  const level = (g) => JSON.parse(addConfig(JSON.stringify({ guards: g }), chat.endowment)).guards.endowment;
  assert.equal(level({ endowment: "off" }), "off");
  assert.equal(level({ endowment: "block" }), "report");
  assert.equal(JSON.parse(addConfig(null, chat.endowment)).guards.endowment, "report");
});

test("a ready repo gets one pull request with both files", async () => {
  const p = await plan();
  assert.equal(p.state, "open");
  assert.equal(p.sha, REF);
  assert.deepEqual(p.files.map((f) => f.path), [CONFIG, CALLER]);
});

test("a repo that is not ready waits for a later run, with the reason", async () => {
  const why = async (change, re) => { const p = await plan(change); assert.equal(p.state, "wait", p.why); assert.match(p.why, re); };
  await why({ gel: { "lib/guards.mjs": 'export const GUARD_NAMES = ["secret-scan"];' } }, /no endowment guard yet/);
  await why({ gel: { "lib/guards.mjs": 'export const GUARD_NAMES = ["endowment"];' } }, /no endowment workflow/);
  await why({ files: { [CONFIG]: chatCfg } }, /no pinned gel commit/);
  await why({ secret: false }, /FLISK_ANALYTICS_KEY is not set/);
  await why({ live: false }, /does not serve \/api\/endowment yet/);
  await why({ files: { ...ready(), "web/src/owned.js": "// later", "test/owned.test.js": "flisk('owned')" } }, /does not send the "owned" event/);
});

test("a repo whose event is newer than the window opens at once, and is judged once the window is full", async () => {
  const before = { "web/src/owned.js": "// no event yet" };
  const gel = { "lib/guards.mjs": 'export const GUARD_NAMES = ["endowment"];', [CALLER]: reusable, "guards/endowment/index.mjs": "judge_after" };
  const config = (p) => JSON.parse(p.files.find((f) => f.path === CONFIG).content).endowment;
  const now = Date.parse("2026-12-21T07:41:00Z");
  for (const past of [before, null]) {
    const p = await planPilot(chat, world({ past, gel }), now);
    assert.equal(p.state, "open", p.why);
    assert.equal(config(p).judge_after, "2027-01-20");
  }
  // sent for the whole window: nothing to hold back
  const asked = [];
  const full = await planPilot(chat, world({ asked, gel }), now);
  assert.equal(config(full).judge_after, undefined);
  assert.deepEqual(asked, [["main", "2026-11-21T07:41:00.000Z"]]);
  // a pinned guard that ignores judge_after would report a miss that did not happen
  const old = await planPilot(chat, world({ past: before }), now);
  assert.equal(old.state, "wait", old.why);
  assert.match(old.why, /cannot hold judging back yet/);
});

test("a token that cannot list secrets does not hold the repo back", async () => {
  assert.equal((await plan({ secret: null })).state, "open");
});

test("an open or merged change means nothing to do, and a closed one is not opened again", async () => {
  const pr = (state) => plan({ prs: [{ url: "u", state }] });
  assert.equal((await pr("OPEN")).state, "done");
  assert.equal((await pr("MERGED")).state, "done");
  assert.equal((await pr("CLOSED")).state, "left");
  const on = JSON.stringify({ endowment: chat.endowment });
  assert.deepEqual(await plan({ files: { [CONFIG]: on, [CALLER]: "x" } }), { state: "done", why: "already on" });
  assert.equal((await plan({ archived: true })).state, "done");
});

test("half of it added by hand gets only the other half", async () => {
  const on = JSON.stringify({ endowment: chat.endowment });
  assert.deepEqual((await plan({ files: { ...ready(), [CONFIG]: on } })).files.map((f) => f.path), [CALLER]);
  assert.deepEqual((await plan({ files: { ...ready(), [CALLER]: "x" } })).files.map((f) => f.path), [CONFIG]);
});

// The script itself, against a gh that answers from a table and writes down every call.
function runScript(replies, script = "scripts/endowment-rollout.mjs") {
  const dir = mkdtempSync(join(tmpdir(), "endowment-"));
  try {
    const log = join(dir, "calls"), gh = join(dir, "gh");
    writeFileSync(join(dir, "replies.json"), JSON.stringify(replies));
    writeFileSync(log, "");
    writeFileSync(gh, `#!${process.execPath}
const fs = require("node:fs");
const args = process.argv.slice(2);
const stdin = args.includes("--input") ? fs.readFileSync(0, "utf8") : "";
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify([args.join(" "), stdin]) + "\\n");
const hit = JSON.parse(fs.readFileSync(${JSON.stringify(join(dir, "replies.json"))}, "utf8")).find(([re]) => new RegExp(re).test(args.join(" ")));
if (!hit) { process.stderr.write("HTTP 404: Not Found\\n"); process.exit(1); }
process.stdout.write(typeof hit[1] === "string" ? hit[1] : JSON.stringify(hit[1]));
`);
    chmodSync(gh, 0o755);
    const fetchStub = `data:text/javascript,globalThis.fetch=async()=>new Response(JSON.stringify({paths:{"/api/endowment":{}}}))`;
    const stdout = execFileSync(process.execPath, ["--import", fetchStub, at(script), "--apply"], { encoding: "utf8", env: { ...process.env, GH_BIN: gh, GEL_PAUSE: "", GEL_BOT_LOGIN: "" } });
    return { stdout, calls: readFileSync(log, "utf8").trim().split("\n").map((l) => JSON.parse(l)) };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
const content = (s) => ({ content: Buffer.from(s).toString("base64") });

test("the job commits both files to gel/endowment, opens one PR and leaves the merge to the merge job", () => {
  const { stdout, calls } = runScript([
    ["^api user$", { login: "bot", id: 1 }],
    ["^api repos/flisk-sh/chat$", { default_branch: "main", archived: false }],
    ["^api repos/flisk-sh/chat/contents/docs/gel.json", content(chatCfg)],
    [`^api repos/flisk-sh/chat/contents/${GEL_CI}`, content(gelYml)],
    ["^api repos/flisk-sh/chat/contents/web/src/owned.js", content("flisk?.('owned')")],
    ["^api repos/flisk-sh/gel/contents/lib/guards.mjs", content('export const GUARD_NAMES = ["endowment"];')],
    [`^api repos/flisk-sh/gel/contents/${CALLER}`, content(reusable)],
    ["^api repos/flisk-sh/gel/releases", []],
    ["^pr list", []],
    ["actions/secrets/FLISK_ANALYTICS_KEY$", {}],
    ["git/trees/main\\?recursive=1$", { tree: [{ path: "web/src/owned.js", type: "blob", size: 20 }] }],
    ["commits\\?sha=main&until=", [{ sha: "old" }]],
    ["git/trees/old\\?recursive=1$", { tree: [{ path: "web/src/owned.js", type: "blob", size: 20 }] }],
    ["git/ref/heads/main$", { object: { sha: "h" } }],
    ["git/commits/h$", { tree: { sha: "t" } }],
    ["^api -X POST repos/flisk-sh/chat/git/", { sha: "new" }],
    ["^pr create", "https://github.com/flisk-sh/chat/pull/1\n"],
    ["^pr merge .* --disable-auto$", ""],
  ]);
  assert.match(stdout, /1 opened.*0 failed/);
  const tree = JSON.parse(calls.find(([a]) => a.includes("git/trees --input"))[1]);
  assert.deepEqual(tree.tree.map((f) => f.path), [CONFIG, CALLER]);
  assert.match(calls.find(([a]) => a.includes("git/refs --input"))[1], /refs\/heads\/gel\/endowment/);
  assert.match(JSON.parse(calls.find(([a]) => a.includes("git/commits --input"))[1]).message, /Signed-off-by: bot/);
  assert.equal(calls.filter(([a]) => a.startsWith("pr create")).length, 1);
  assert.ok(!calls.some(([a]) => a.includes("--auto ") || a.endsWith("--auto")));
});

test("a second run finds the PR and writes nothing", () => {
  const { stdout, calls } = runScript([
    ["^api user$", { login: "bot", id: 1 }],
    ["^api repos/flisk-sh/chat$", { default_branch: "main", archived: false }],
    ["^api repos/flisk-sh/chat/contents/docs/gel.json", content(chatCfg)],
    ["^pr list", [{ url: "https://github.com/flisk-sh/chat/pull/1", state: "OPEN" }]],
  ]);
  assert.match(stdout, /0 opened, 1 already done/);
  assert.ok(!calls.some(([a]) => a.includes("-X ") || a.startsWith("pr create")));
});

test("the pin bump job moves the caller this job wrote, so nobody has to", () => {
  const NEW = "c".repeat(40);
  const { stdout, calls } = runScript([
    ["^api repos/flisk-sh/gel/commits/c+/check-runs", { check_runs: ["selftest", "gel / GEL guards"].map((name) => ({ name, status: "completed", conclusion: "success" })) }],
    ["^api repos/flisk-sh/gel/commits\\?sha=main", [{ sha: NEW }]],
    ["^api repos/flisk-sh/gel/contents/lib/guards.mjs", content('export const GUARD_NAMES = ["endowment"];')],
    ["^api repos/flisk-sh/gel/releases", []],
    ["^api repos/flisk-sh/gel/compare/", { status: "ahead" }],
    ["^api repos/flisk-sh/gel/contents/lib/config.mjs", content("export const INPUT_ENV = {};")],
    ["^api user$", { login: "bot", id: 1 }],
    ["^repo list", [{ name: "chat", defaultBranchRef: { name: "main" } }]],
    [`^api repos/flisk-sh/chat/contents/${GEL_CI}`, content(gelYml.replaceAll("b".repeat(40), NEW).replaceAll(REF, NEW))],
    [`^api repos/flisk-sh/chat/contents/${CALLER}`, content(callerWorkflow(chat, REF))],
    ["^pr list", []],
    ["git/ref/heads/main$", { object: { sha: "h" } }],
    ["git/commits/h$", { tree: { sha: "t" } }],
    ["^api -X POST repos/flisk-sh/chat/git/", { sha: "new" }],
    ["^pr create", "https://github.com/flisk-sh/chat/pull/2\n"],
    ["^search prs", []],
  ], "scripts/bump-pins.mjs");
  assert.match(stdout, /1 opened.*0 failed/);
  const caller = JSON.parse(calls.find(([a]) => a.includes("git/trees --input"))[1]).tree.find((f) => f.path === CALLER).content;
  // gel.yml was already on the target: the caller alone being behind is reason enough, and uses and gel_ref move together
  assert.equal(caller, callerWorkflow(chat, NEW));
});
