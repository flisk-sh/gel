import { spawnSync, execFileSync } from "node:child_process";
import { writeFileSync, rmSync, mkdtempSync, cpSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const srv = Bun.serve({ port: 0, fetch: async (r) => { const p = new URL(r.url).pathname; const f = Bun.file("dist" + (p === "/" ? "/index.html" : p)); return (await f.exists()) ? new Response(f) : new Response("nf", { status: 404 }); } });
async function dump(flag, q) {
  const proc = Bun.spawn([CHROME, "--headless=new", "--disable-gpu", "--no-sandbox", flag, "--dump-dom", `http://localhost:${srv.port}/${q}`], { stdout: "pipe", stderr: "ignore" });
  const dom = await new Response(proc.stdout).text();
  await proc.exited;
  return dom;
}
// render time: real clock, median of 3 (the first run is a cold Chrome start)
const times = [];
for (let i = 0; i < 3; i++) times.push(Number((await dump("--timeout=6000", "")).match(/data-render-ms="(\d+)"/)?.[1] ?? Number.NaN));
times.sort((a, b) => a - b);
const ms = times[1];
// shortcuts + cards: virtual time so the page's timers all fire before the DOM is read
const dom = await dump("--virtual-time-budget=3000", "?selftest");
srv.stop();
const cards = (dom.match(/data-card="/g) ?? []).length;
const shortcuts = dom.match(/data-shortcuts="(\w+)"/)?.[1] ?? "missing";
// GEL scans git-tracked files only inside a checkout, so scan a plain copy of the board (no node_modules, dist, .git)
const tmp = mkdtempSync(join(tmpdir(), "board-gel-"));
cpSync(".", tmp, { recursive: true, filter: (f) => !/(^|\/)(node_modules|dist|\.git)(\/|$)/.test(f) });
const runGel = () => spawnSync(process.execPath, [new URL("../bin/gel.mjs", import.meta.url).pathname, "run", "--root", tmp], { encoding: "utf8" });
const gel = runGel();
// the GEL check must be able to fail: plant a realistic key, expect a non-zero exit
const KEY = ["AKIA", "Q7X2M9P4R6T8V3N5"].join(""); // joined at runtime so this file holds no key literal
writeFileSync(join(tmp, "src/leak.js"), `const k = "${KEY}";\n`);
const gelCanFail = runGel().status !== 0;
rmSync(tmp, { recursive: true, force: true });

// the real pipeline with a fake agent: API -> git worktree -> agent commit -> real GEL on the diff -> gate
async function serverCheck() {
  const here = new URL(".", import.meta.url).pathname;
  const repo = mkdtempSync(join(tmpdir(), "board-repo-")), out = mkdtempSync(join(tmpdir(), "board-out-"));
  const sh = (...a) => execFileSync("git", a, { cwd: repo, stdio: "ignore" });
  sh("init", "-q", "-b", "main"); writeFileSync(join(repo, "README.md"), "# t\n"); sh("add", "-A"); sh("-c", "user.name=t", "-c", "user.email=t@localhost", "commit", "-qm", "init");
  const port = 5300 + Math.floor(Math.random() * 500), base = `http://127.0.0.1:${port}`;
  const srv = Bun.spawn([process.execPath, join(here, "server.mjs")], { stdout: "ignore", stderr: "ignore", env: { ...process.env, BOARD_REPO: repo, BOARD_GEL_BIN: join(here, "../bin/gel.mjs"), BOARD_AGENT_BIN: join(here, "test/fake-agent.mjs"), BOARD_STATE: join(out, "state.json"), BOARD_WORK: join(out, "work"), BOARD_API_PORT: String(port) } });
  const res = { pass: false, leakBlocked: false, rejectsNoHeader: false };
  try {
    for (let i = 0; i < 50; i++) { try { if ((await fetch(base + "/api/health")).ok) break; } catch {} await Bun.sleep(100); }
    const post = (id, body, headers = { "x-board": "1" }) => fetch(base + "/api/assign", { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify({ id, title: "t " + id, body }) });
    res.rejectsNoHeader = (await post("ENG-903", "", {})).status === 403;
    await post("ENG-901", "clean change"); await post("ENG-902", "change with [leak]");
    let runs = [];
    for (let i = 0; i < 300; i++) { runs = await (await fetch(base + "/api/runs")).json(); if (runs.length === 2 && runs.every((r) => !["working", "checking"].includes(r.state))) break; await Bun.sleep(100); }
    const r1 = runs.find((r) => r.id === "ENG-901"), r2 = runs.find((r) => r.id === "ENG-902");
    res.pass = r1?.state === "pass" && r1.files >= 1 && r1.guards.length > 0;
    res.leakBlocked = r2?.state === "fail" && r2.failed.includes("secret-scan");
    res.states = [r1?.state, r2?.state];
  } finally { srv.kill(); rmSync(repo, { recursive: true, force: true }); rmSync(out, { recursive: true, force: true }); }
  return res;
}
const server = await serverCheck();
const res = { renderMsMedian: ms, runs: times, renderUnder100: ms < 100, cards, cardsOk: cards === readdirSync("issues").filter((f) => f.endsWith(".md")).length, shortcuts, gelExit: gel.status, gelCanFail, server };
console.log(JSON.stringify(res));
process.exit(res.renderUnder100 && res.cardsOk && shortcuts === "ok" && gel.status === 0 && gelCanFail && server.pass && server.leakBlocked && server.rejectsNoHeader ? 0 : 1);
