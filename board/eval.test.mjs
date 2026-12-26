// The board's eval: run it with `bun run build && bun test eval.test.mjs`.
// It loads dist/ in headless Chrome, runs the real pipeline with a fake agent, and runs GEL on the board.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync, execFileSync } from "node:child_process";
import { writeFileSync, readFileSync, rmSync, mkdtempSync, mkdirSync, cpSync, readdirSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { GUARD_NAMES } from "../lib/guards.mjs";
import { GATE } from "./server.mjs";
import { result } from "./actions-result.mjs";
import { mergeSaved, guardRowsFor, agentNote } from "./src/logic.js";
import { namesFile, parseBlocks, applyBlocks, pickFiles, endpoint } from "./inference-agent.mjs";
import { fileURLToPath } from "node:url";

const HERE = fileURLToPath(new URL(".", import.meta.url));
const GEL_BIN = join(HERE, "../bin/gel.mjs");
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const GIT = ["/usr/bin/git", "/opt/homebrew/bin/git", "/usr/local/bin/git"].find((p) => existsSync(p)) ?? "/usr/bin/git";

// ---- the page, in headless Chrome ----
const pageServer = Bun.serve({ port: 0, fetch: async (r) => { const p = new URL(r.url).pathname; const f = Bun.file("dist" + (p === "/" ? "/index.html" : p)); return (await f.exists()) ? new Response(f) : new Response("nf", { status: 404 }); } });
async function dump(flag, q) {
  const proc = Bun.spawn([CHROME, "--headless=new", "--disable-gpu", "--no-sandbox", flag, "--dump-dom", `http://localhost:${pageServer.port}/${q}`], { stdout: "pipe", stderr: "ignore" });
  const dom = await new Response(proc.stdout).text();
  await proc.exited;
  return dom;
}
// render time: real clock, median of 3 (the first run is a cold Chrome start)
const times = [];
for (let i = 0; i < 3; i++) times.push(Number((await dump("--timeout=6000", "")).match(/data-render-ms="(\d+)"/)?.[1] ?? Number.NaN));
times.sort((a, b) => a - b);
const renderMs = times[1];
// shortcuts + cards: virtual time so the page's timers all fire before the DOM is read
const dom = await dump("--virtual-time-budget=3000", "?selftest");
pageServer.stop();
const cards = (dom.match(/data-card="/g) ?? []).length;
const shortcuts = dom.match(/data-shortcuts="([^"]+)"/)?.[1] ?? "missing";

// ---- GEL on the board ----
// GEL scans git-tracked files only inside a checkout, so scan a plain copy of the board (no node_modules, dist, .git)
const tmp = mkdtempSync(join(tmpdir(), "board-gel-"));
cpSync(".", tmp, { recursive: true, filter: (f) => !/(^|\/)(node_modules|dist|\.git)(\/|$)/.test(f) });
// The copy scans as a repo of its own, so only the gate guards block; the rest (LICENSE, SECURITY.md and so on) are the root repo's job.
// GEL blocks every guard a config does not list when mode is "block", so every guard is listed here.
mkdirSync(join(tmp, "docs"), { recursive: true });
writeFileSync(join(tmp, "docs/gel.json"), JSON.stringify({ mode: "block", guards: Object.fromEntries(GUARD_NAMES.map((g) => [g, GATE.includes(g) ? "block" : "report"])) }));
const runGel = () => spawnSync(process.execPath, [GEL_BIN, "run", "--root", tmp], { encoding: "utf8" });
const gelClean = runGel().status;
const KEY = ["AKIA", "Q7X2M9P4R6T8V3N5"].join(""); // joined at runtime so this file holds no key literal
writeFileSync(join(tmp, "src/leak.js"), `const k = "${KEY}";\n`);
const gelWithLeak = runGel().status;
rmSync(tmp, { recursive: true, force: true });

// ---- the real pipeline with a fake agent: API -> git worktree -> agent commit -> real GEL on the diff -> gate ----
const repo = mkdtempSync(join(tmpdir(), "board-repo-")), out = mkdtempSync(join(tmpdir(), "board-out-"));
const sh = (...a) => execFileSync(GIT, a, { cwd: repo, stdio: "ignore" });
sh("init", "-q", "-b", "main"); writeFileSync(join(repo, "README.md"), "# t\n"); sh("add", "-A"); sh("-c", "user.name=t", "-c", "user.email=t@localhost", "commit", "-qm", "init");
const port = 5300 + Math.floor(Math.random() * 500), api = `http://127.0.0.1:${port}`;
const apiProc = Bun.spawn([process.execPath, join(HERE, "server.mjs")], { stdout: "ignore", stderr: "ignore", env: { ...process.env, BOARD_REPO: repo, BOARD_GIT: GIT, BOARD_GEL_BIN: GEL_BIN, BOARD_AGENT_BIN: join(HERE, "test/fake-agent.mjs"), BOARD_STATE: join(out, "state.json"), BOARD_WORK: join(out, "work"), BOARD_API_PORT: String(port) } });
let r1, r2, noHeaderStatus;
try {
  for (let i = 0; i < 50; i++) { try { if ((await fetch(api + "/api/health")).ok) break; } catch { /* not up yet */ } await Bun.sleep(100); }
  const post = (id, body, headers = { "x-board": "1" }) => fetch(api + "/api/assign", { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify({ id, title: "t " + id, body }) });
  noHeaderStatus = (await post("ENG-903", "", {})).status;
  await post("ENG-901", "clean change"); await post("ENG-902", "change with [leak]");
  let runs = [];
  for (let i = 0; i < 300; i++) { runs = await (await fetch(api + "/api/runs")).json(); if (runs.length === 2 && runs.every((r) => !["working", "checking"].includes(r.state))) break; await Bun.sleep(100); }
  r1 = runs.find((r) => r.id === "ENG-901"); r2 = runs.find((r) => r.id === "ENG-902");
} finally { apiProc.kill(); rmSync(repo, { recursive: true, force: true }); rmSync(out, { recursive: true, force: true }); }

// ---- the same, in actions mode: a fake `gh` stands in for GitHub, so nothing is dispatched for real ----
const actOut = mkdtempSync(join(tmpdir(), "board-act-"));
const aport = port + 1, aapi = `http://127.0.0.1:${aport}`;
const actProc = Bun.spawn([process.execPath, join(HERE, "server.mjs")], { stdout: "ignore", stderr: "ignore", env: { ...process.env, BOARD_AGENT_MODE: "actions", BOARD_GH: join(HERE, "test/fake-gh.mjs"), BOARD_FAKE_GH_DIR: join(actOut, "gh"), BOARD_POLL_MS: "100", BOARD_STATE: join(actOut, "state.json"), BOARD_WORK: join(actOut, "work"), BOARD_API_PORT: String(aport) } });
let a1, a2, aMode, vagueStatus, vagueBody, vagueRuns;
try {
  for (let i = 0; i < 50; i++) { try { aMode = (await (await fetch(aapi + "/api/health")).json()).mode; break; } catch { await Bun.sleep(100); } }
  const apost = (id, body) => fetch(aapi + "/api/assign", { method: "POST", headers: { "content-type": "application/json", "x-board": "1" }, body: JSON.stringify({ id, title: "t " + id, body }) });
  const vague = await apost("ENG-913", "make it better"); vagueStatus = vague.status; vagueBody = await vague.json();
  await apost("ENG-911", "clean change in README.md"); await apost("ENG-912", "change in README.md with [leak]");
  let aruns = [];
  for (let i = 0; i < 100; i++) { aruns = await (await fetch(aapi + "/api/runs")).json(); if (aruns.length === 2 && aruns.every((r) => !["working", "checking"].includes(r.state))) break; await Bun.sleep(100); }
  vagueRuns = aruns.filter((r) => r.id === "ENG-913").length; a1 = aruns.find((r) => r.id === "ENG-911"); a2 = aruns.find((r) => r.id === "ENG-912");
} finally { actProc.kill(); rmSync(actOut, { recursive: true, force: true }); }
const planted = result(JSON.stringify({ results: [{ guard: "secret-scan", pass: false }, { guard: "pinned-actions", pass: true }] }), 2);

// ---- the inference agent, against a fake inference endpoint (no network, no key) ----
const block = (path, search, replace) => `FILE: ${path}\n<<<<<<< SEARCH\n${search}\n=======\n${replace}\n>>>>>>> REPLACE`;
const fakeModel = Bun.serve({ port: 0, fetch: async (req) => {
  const prompt = (await req.json()).messages[0].content;
  const evil = prompt.includes("[evil]");
  const reply = evil ? block(".github/workflows/x.yml", "name: x", "name: pwned") + "\n" + block("README.md", "not in the file", "x") : block("README.md", "teh project", "the project");
  return Response.json({ choices: [{ message: { content: reply } }] });
} });
const infRepo = mkdtempSync(join(tmpdir(), "board-inf-"));
const infGit = (...a) => execFileSync(GIT, a, { cwd: infRepo, stdio: "ignore" });
infGit("init", "-q", "-b", "main"); mkdirSync(join(infRepo, ".github/workflows"), { recursive: true });
writeFileSync(join(infRepo, "README.md"), "# demo\n\nteh project does things.\n"); writeFileSync(join(infRepo, ".github/workflows/x.yml"), "name: x\n");
infGit("add", "-A"); infGit("-c", "user.name=t", "-c", "user.email=t@localhost", "commit", "-qm", "init");
const runInf = async (body) => {
  const p = Bun.spawn([process.execPath, join(HERE, "inference-agent.mjs")], { cwd: infRepo, stdout: "pipe", stderr: "pipe", env: { ...process.env, BOARD_GIT: GIT, ISSUE_ID: "ENG-1", ISSUE_TITLE: "Fix README", ISSUE_BODY: body, FLISK_INFERENCE_KEY: "test-key-not-real", FLISK_INFERENCE_URL: `http://127.0.0.1:${fakeModel.port}/v1` } });
  const text = (await new Response(p.stdout).text()) + (await new Response(p.stderr).text());
  return { text, code: await p.exited };
};
const inf1 = await runInf("README.md has a typo");
const infReadme = readFileSync(join(infRepo, "README.md"), "utf8");
const inf2 = await runInf("README.md [evil]");
const infWorkflow = readFileSync(join(infRepo, ".github/workflows/x.yml"), "utf8");
fakeModel.stop(); rmSync(infRepo, { recursive: true, force: true });
const dup = applyBlocks(parseBlocks(block("a.md", "x", "y")), { "a.md": "x and x" });

console.log(JSON.stringify({ renderMsMedian: renderMs, runs: times, cards, shortcuts, gelClean, gelWithLeak, apiStates: [r1?.state, r2?.state], actionsStates: [a1?.state, a2?.state], noHeaderStatus }));

test("first render is under 100ms (median of 3)", () => assert.ok(renderMs < 100, `median ${renderMs}ms, runs ${times}`));
test("shows one card per issue file", () => assert.equal(cards, readdirSync("issues").filter((f) => f.endsWith(".md")).length));
test("select, blocked close, assign, close, create, palette and view toggle all work", () => assert.equal(shortcuts, "ok"));
test("GEL is clean on the board", () => assert.equal(gelClean, 0));
test("GEL fails when a key is planted", () => assert.notEqual(gelWithLeak, 0));
test("a clean agent run goes green and records its diff and guards", () => { assert.equal(r1?.state, "pass"); assert.ok(r1.files >= 1 && r1.guards.length > 0); });
test("an agent run that leaks a key is blocked by secret-scan", () => { assert.equal(r2?.state, "fail"); assert.ok(r2.failed.includes("secret-scan")); });
test("the API refuses a request without the x-board header", () => assert.equal(noHeaderStatus, 403));
test("actions mode: a clean workflow run goes green and links its pull request", () => { assert.equal(aMode, "actions"); assert.equal(a1?.state, "pass"); assert.match(a1.prUrl, /\/pull\//); assert.ok(a1.runUrl); });
test("actions mode: a workflow run whose record fails secret-scan is blocked", () => { assert.equal(a2?.state, "fail"); assert.deepEqual(a2.failed, ["secret-scan"]); });
test("the result script gates on secret-scan only for the gate guards", () => { assert.equal(planted.state, "fail"); assert.deepEqual(planted.failed, ["secret-scan"]); assert.equal(result(JSON.stringify({ results: [{ guard: "readme", pass: false }] }), 1).state, "pass"); });
test("inference agent: applies a SEARCH/REPLACE edit to the file the issue names", () => { assert.equal(inf1.code, 0, inf1.text); assert.match(infReadme, /the project does things/); assert.ok(!inf1.text.includes("test-key-not-real")); });
test("inference agent: refuses .github/ and a SEARCH that does not match, and leaves the files alone", () => { assert.equal(inf2.code, 0, inf2.text); assert.equal(infWorkflow, "name: x\n"); assert.match(inf2.text, /not a file I may edit/); assert.match(inf2.text, /SEARCH text not found/); });
test("inference agent: a SEARCH that matches twice is skipped; protected paths are never picked; http is loopback only", () => {
  assert.deepEqual(dup.changed, []); assert.match(dup.skipped[0], /more than once/);
  assert.deepEqual(pickFiles([".github/workflows/x.yml", "docs/gel.json", "package.json", "README.md"], "edit README.md and package.json and .github/workflows/x.yml"), ["README.md"]);
  assert.throws(() => endpoint("http://example.com/v1")); assert.ok(endpoint("https://inference.flisk.si/v1/").endsWith("/v1"));
});
test("a saved board still shows an issue file added since, and keeps the saved state of the others", () => {
  const merged = mergeSaved([{ id: "ENG-2", status: "doing" }, { id: "ENG-1", status: "done" }], [{ id: "ENG-1", status: "todo" }, { id: "ENG-10", status: "review" }, { id: "ENG-2", status: "todo" }]);
  assert.deepEqual(merged.map((i) => `${i.id}:${i.status}`), ["ENG-1:done", "ENG-2:doing", "ENG-10:review"]);
  assert.equal(mergeSaved(null, [{ id: "ENG-1" }]).length, 1);
});
test("a real run with no guard results shows every guard as not run, never pass", () => {
  const names = ["secret-scan", "pinned-actions"];
  assert.ok(guardRowsFor({ agent: "fail", run: { state: "fail", guards: [] } }, [], names).every((r) => r.st === "none" && r.note === "not run"));
  assert.ok(guardRowsFor({ agent: "working", run: { state: "working", guards: [] } }, [], names).every((r) => r.st === "run"));
  assert.equal(guardRowsFor({ agent: "fail", gelFails: "secret-scan" }, [], names)[1].st, "pass"); // simulated runs keep their old rows
});
test("the footer says how the agent really runs", () => {
  assert.match(agentNote(true, "actions"), /GitHub Actions workflow/);
  assert.match(agentNote(true, "local"), /own git worktree/);
  assert.match(agentNote(false, ""), /simulated/);
});
test("actions mode with the inference agent refuses an issue that names no file, and starts no run", () => { assert.equal(vagueStatus, 422); assert.match(vagueBody.error, /names no file/); assert.equal(vagueRuns, 0); });
test("namesFile: a path or a file name counts, a protected file or a loose word does not", () => {
  const files = ["board/README.md", "lib/guards.mjs", "package.json", ".github/workflows/ci.yml"];
  assert.ok(namesFile(files, "In board/README.md change X"));
  assert.ok(namesFile(files, "fix the typo in guards.mjs"));
  assert.ok(!namesFile(files, "Show GEL status on each card, run the guards"));
  assert.ok(!namesFile(files, "bump package.json and edit ci.yml"));
});
