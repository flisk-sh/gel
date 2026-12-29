import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { addConfig, callerProblem, callerWorkflow, engineRefs, planPilot, readPilots, CALLER, CONFIG, GEL_CI } from "../lib/endowment-rollout.mjs";
import { run as endowment } from "../house/flisk/endowment/index.mjs";
import { run as permissions } from "../guards/workflow-permissions/index.mjs";
import { run as timeouts } from "../guards/workflow-timeouts/index.mjs";
import { run as pinned } from "../guards/pinned-actions/index.mjs";
import { run as sharedCi } from "../house/flisk/shared-ci/index.mjs";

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
    files: { [CONFIG]: chatCfg, [GEL_CI]: gelYml },
    gel: { "lib/guards.mjs": 'export const GUARD_NAMES = ["secret-scan", "endowment"];', "lib/endowment.mjs": "export function countUnits() {}", [CALLER]: reusable },
    prs: [], archived: false, up: true, secret: true, ...change,
  };
  return {
    info: () => ({ base: "main", archived: w.archived }),
    read: (repo, path) => (repo === "flisk-sh/gel" ? w.gel : w.files)[path] ?? null,
    prs: () => w.prs,
    hasSecret: () => w.secret,
    pageUp: async () => w.up,
    version: () => "v1.18.0",
  };
}
const plan = (change, pilot = chat) => planPilot(pilot, world(change));
const ready = () => ({ [CONFIG]: chatCfg, [GEL_CI]: gelYml });

test("each pilot says what a visitor gets: a visit, a count, or both", () => {
  assert.deepEqual(pilots.map((p) => [p.repo.split("/")[1], Boolean(p.endowment.url), p.endowment.unit]), [["chat", true, "saved chats"], ["grow", true, undefined], ["founder", true, undefined], ["pages", false, "pages by visitors"], ["link-preview", false, "MCP tool calls"], ["maps", false, "MCP tool calls"], ["search", false, "MCP tool calls"], ["fleet", false, "MCP tool calls"], ["analytics", false, "MCP tool calls"], ["jobs", false, "MCP tool calls"], ["citable", false, "MCP tool calls"], ["readme-score", false, "MCP tool calls"], ["run-my-agents", false, "MCP tool calls"], ["awesome-claude-skills", false, "MCP tool calls"]]);
});

test("link-preview is counted through a public link, with no secret", () => {
  const pilot = pilots.find((p) => p.repo === "flisk-sh/link-preview");
  assert.equal(pilot.measure_secret, undefined);
  assert.equal(pilot.endowment.count, "https://link-preview.flisk.si/api/count");
});

test("every pilot's block passes the guard once a visit kept something", () => {
  for (const p of pilots) {
    const entries = [...(p.endowment.url ? [{ page: p.endowment.url, box: true, kept: "saved in the browser" }] : []), ...(p.endowment.count ? [{ unit: p.endowment.unit, made: 3 }] : [])];
    const result = JSON.stringify({ measuredAt: new Date().toISOString(), entries });
    const res = endowment({ cfg: { endowment: p.endowment }, files: ["docs/endowment.json"], read: () => result });
    assert.deepEqual(res.findings, [], p.repo);
  }
});

test("a pilot the job must not act on is refused", () => {
  const one = (p) => () => readPilots(JSON.stringify({ pilots: [p] }));
  const good = { repo: "flisk-sh/x", endowment: { url: "https://a.test/" } };
  assert.equal(one(good)().length, 1);
  assert.throws(one({ ...good, repo: "other/x" }), /repo must be/);
  assert.throws(one({ ...good, repo: "flisk-sh/secrets" }), /merged by a person/);
  for (const url of ["http://a.test/x", "https://a.test/$(x)", "not a link"]) assert.throws(one({ ...good, endowment: { url } }), /https/, url);
  assert.throws(one({ ...good, endowment: {} }), /"endowment.url", "endowment.count" or both/);
  assert.equal(one({ ...good, endowment: { unit: "pages", count: "node scripts/c.mjs" } })().length, 1);
  for (const count of ["node c.mjs; rm x", "sh c.sh", "http://a.test/n"]) assert.throws(one({ ...good, endowment: { unit: "pages", count } }), /plain https link or/, count);
  assert.throws(one({ ...good, endowment: { count: "node c.mjs" } }), /needs an "endowment.unit"/);
  assert.throws(one({ ...good, measure_secret: "KEY }}\n run: x" }), /secret name/);
});

test("the engine is gel_ref or the action pin, never the pin of the reusable workflow alone", () => {
  assert.deepEqual(engineRefs(gelYml), [REF]);
  assert.deepEqual(engineRefs(`- uses: flisk-sh/gel@${REF} # v1`), [REF]);
  assert.deepEqual(engineRefs(`uses: flisk-sh/gel/.github/workflows/gel.yml@${REF}`), []);
  assert.deepEqual(engineRefs(`# gel_ref: ${REF}\nwith: { gel_ref: v1 }`), []);
});

test("the caller fits gel's own reusable workflow, so GitHub accepts it", () => {
  assert.equal(callerProblem(reusable, callerWorkflow(REF, undefined, "FLISK_ANALYTICS_KEY")), null);
  const needs = "on:\n  workflow_call:\n    inputs:\n      url:\n        required: true\n      gel_ref:\n        type: string\n";
  assert.match(callerProblem(needs, callerWorkflow(REF, undefined, "FLISK_ANALYTICS_KEY")), /requires the input "url"/);
  assert.match(callerProblem("on:\n  workflow_call:\n    inputs:\n      ref:\n        type: string\n", callerWorkflow(REF, undefined, "FLISK_ANALYTICS_KEY")), /takes no input "gel_ref"/);
  assert.match(callerProblem("on:\n  push:\n", callerWorkflow(REF, undefined, "FLISK_ANALYTICS_KEY")), /not a reusable workflow/);
});

test("the caller is weekly, pinned to the repo's gel commit, and hands over only the key it was given", () => {
  assert.match(callerWorkflow(REF, undefined, "K_1"), /gel_ref: a{40}\n {4}secrets:\n {6}measure_secret: \$\{\{ secrets\.K_1 \}\}\n$/);
  assert.equal(callerProblem(reusable, callerWorkflow(REF, undefined, "K_1")), null);
  const out = callerWorkflow(REF, "v1.18.0");
  assert.match(out, /uses: flisk-sh\/gel\/\.github\/workflows\/endowment\.yml@a{40} # v1\.18\.0 \(\+aaaaaaa\)\n {4}with:\n {6}gel_ref: a{40}\n$/);
  assert.match(out, /cron: "41 5 \* \* 1"/);
  assert.doesNotMatch(out, /secrets/);
  // a run on push would put a red check on a merge commit whenever the page keeps nothing
  assert.doesNotMatch(out, /^ {2}(push|pull_request):/m);
  assert.throws(() => callerWorkflow("main"), /full commit SHA/);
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
  await why({ gel: { "lib/guards.mjs": 'export const GUARD_NAMES = ["secret-scan"];' } }, /cannot visit and count yet/);
  // the guard of an older gel asked analytics: it would reject a block that names a page
  await why({ gel: { "lib/endowment.mjs": "export async function measure() {}", [CALLER]: reusable } }, /cannot visit and count yet/);
  await why({ gel: { "lib/endowment.mjs": "countUnits" } }, /no endowment workflow/);
  await why({ files: { [CONFIG]: chatCfg } }, /no pinned gel commit/);
  await why({ up: false }, /does not answer/);
  const [c, , , pages] = pilots;
  const missing = async (pilot, change, re) => { const p = await plan(change, pilot); assert.equal(p.state, "wait", p.why); assert.match(p.why, re); };
  await missing(c, { secret: false }, /FLISK_ANALYTICS_KEY is not set/);
  await missing(pages, {}, /count script scripts\/endowment-count\.mjs is not there yet/);
  // a count needs no page to be up
  assert.equal((await plan({ up: false, files: { ...ready(), "scripts/endowment-count.mjs": "x" } }, pages)).state, "open");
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
function runScript(replies, script = "scripts/endowment-rollout.mjs", args = ["--only", "chat"]) {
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
    const fetchStub = `data:text/javascript,globalThis.fetch=async()=>new Response("ok")`;
    const stdout = execFileSync(process.execPath, ["--import", fetchStub, at(script), "--apply", ...args], { encoding: "utf8", env: { ...process.env, GH_BIN: gh, GEL_PAUSE: "", GEL_BOT_LOGIN: "" } });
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
    ["^api repos/flisk-sh/gel/contents/lib/endowment.mjs", content("export function countUnits() {}")],
    [`^api repos/flisk-sh/gel/contents/${CALLER}`, content(reusable)],
    ["^api repos/flisk-sh/gel/releases", []],
    ["^pr list", []],
    ["actions/secrets/FLISK_ANALYTICS_KEY$", {}],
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

test("the batch job moves the caller this job wrote, so nobody has to", () => {
  const NEW = "c".repeat(40);
  const { stdout, calls } = runScript([
    ["^api repos/flisk-sh/gel/commits/c+/check-runs", { check_runs: ["selftest", "gel / GEL guards"].map((name) => ({ name, status: "completed", conclusion: "success" })) }],
    ["^api repos/flisk-sh/gel/commits\\?sha=main", [{ sha: NEW }]],
    ["^api repos/flisk-sh/gel/contents/lib/guards.mjs", content('export const GUARD_NAMES = ["endowment"];')],
    ["^api repos/flisk-sh/gel/releases", []],
    ["^api repos/flisk-sh/gel/compare/", { status: "ahead" }],
    ["^api repos/flisk-sh/gel/contents/lib/config.mjs", content("export const INPUT_ENV = {};")],
    ["^api repos/flisk-sh/gel/git/trees/c+\\?recursive=1", { tree: [] }],
    ["^api repos/flisk-sh/chat/git/trees/main\\?recursive=1", { tree: [] }],
    ["^api user$", { login: "bot", id: 1 }],
    ["^repo list", [{ name: "chat", defaultBranchRef: { name: "main" } }]],
    [`^api repos/flisk-sh/chat/contents/${GEL_CI}`, content(gelYml.replaceAll("b".repeat(40), NEW).replaceAll(REF, NEW))],
    [`^api repos/flisk-sh/chat/contents/${CALLER}`, content(callerWorkflow(REF, undefined, "FLISK_ANALYTICS_KEY"))],
    ["^pr list", []],
    ["git/ref/heads/main$", { object: { sha: "h" } }],
    ["git/commits/h$", { tree: { sha: "t" } }],
    ["^api -X POST repos/flisk-sh/chat/git/", { sha: "new" }],
    ["^pr create", "https://github.com/flisk-sh/chat/pull/2\n"],
    ["^search prs", [{ url: "https://github.com/flisk-sh/chat/pull/1", repository: { nameWithOwner: "flisk-sh/chat" } }]],
    ["^api repos/flisk-sh/chat/pulls/1/commits", [{ author: { login: "bot" }, commit: { message: "chore(gel): bump pin to abc1234" } }]],
    ["^pr (close|merge)", ""],
  ], "scripts/batch.mjs", ["--only-producer", "pin"]);
  assert.match(stdout, /1 opened.*0 failed/);
  // a pull request left on the pin's old branch would only conflict with this one
  assert.ok(calls.some(([a]) => a.startsWith("pr close https://github.com/flisk-sh/chat/pull/1 --delete-branch")));
  const caller = JSON.parse(calls.find(([a]) => a.includes("git/trees --input"))[1]).tree.find((f) => f.path === CALLER).content;
  // gel.yml was already on the target: the caller alone being behind is reason enough, and uses and gel_ref move together
  assert.equal(caller, callerWorkflow(NEW, undefined, "FLISK_ANALYTICS_KEY"));
});

test("every MCP server pilot is counted through its own public link, with no secret", () => {
  for (const p of pilots.filter((x) => x.endowment.unit === "MCP tool calls")) {
    assert.equal(p.measure_secret, undefined);
    assert.match(p.endowment.count, /^https:\/\/[a-z-]+\.flisk\.si\/api\/count$/);
  }
});
