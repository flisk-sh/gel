// Local API for the board: assigning an issue starts a real coding agent in its own git worktree,
// then runs real GEL on what the agent changed. It never pushes. Bound to 127.0.0.1 only.
// With BOARD_AGENT_MODE=actions, assign dispatches the board-agent GitHub Actions workflow instead and follows that run with `gh`.
// Known limits: (1) the worktree is cut from the last COMMIT, so uncommitted work is not in it; (2) this is not a sandbox:
// the agent's Read tool can read files outside its worktree, so only assign issues whose text you wrote or trust.
import http from "node:http";
import { spawn, execFileSync, execFile } from "node:child_process";
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { tmpdir, homedir } from "node:os";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { GATE } from "./gate.mjs";
import { namesFile } from "./inference-agent.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(process.env.BOARD_REPO ?? join(HERE, ".."));
const GEL_BIN = resolve(process.env.BOARD_GEL_BIN ?? join(HERE, "../bin/gel.mjs"));
const AGENT_BIN = process.env.BOARD_AGENT_BIN ?? [join(homedir(), ".local/bin/claude"), "/usr/local/bin/claude", "/opt/homebrew/bin/claude"].find((p) => existsSync(p)) ?? "claude";
const PORT = Number(process.env.BOARD_API_PORT ?? 5174);
const MAX_MS = Number(process.env.BOARD_AGENT_TIMEOUT_MS ?? 10 * 60 * 1000);
const STATE_FILE = process.env.BOARD_STATE ?? join(HERE, ".runs/state.json");
const WORK = process.env.BOARD_WORK ?? join(tmpdir(), "gel-board-agents");
const ORIGINS = (process.env.BOARD_ORIGINS ?? "http://localhost:5173,http://127.0.0.1:5173").split(",");
export { GATE };
const ALLOWED = ["Read", "Edit", "Write", "Glob", "Grep", "Bash(git status:*)", "Bash(git diff:*)", "Bash(git add:*)", "Bash(git commit:*)", "Bash(git log:*)", "Bash(ls:*)", "Bash(cat:*)", "Bash(node bin/gel.mjs:*)"].join(",");

// absolute paths, not a PATH lookup: the first one that exists wins; an env var overrides
const firstExisting = (list, fallback) => list.find((p) => existsSync(p)) ?? fallback;
const GIT = process.env.BOARD_GIT ?? firstExisting(["/usr/bin/git", "/opt/homebrew/bin/git", "/usr/local/bin/git"], "/usr/bin/git");
const GH = process.env.BOARD_GH ?? firstExisting(["/opt/homebrew/bin/gh", "/usr/local/bin/gh", "/usr/bin/gh"], "/usr/local/bin/gh");
const MODE = process.env.BOARD_AGENT_MODE === "actions" ? "actions" : "local";
const ENGINE = process.env.BOARD_ENGINE === "claude" ? "claude" : "inference";
const WORKFLOW = "board-agent.yml", REF = process.env.BOARD_REF ?? "main", POLL_MS = Number(process.env.BOARD_POLL_MS ?? 5000);
const git = (cwd, ...a) => execFileSync(GIT, a, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const children = new Map();
let runs = {};
try { runs = JSON.parse(readFileSync(STATE_FILE, "utf8")); } catch {}
for (const r of Object.values(runs)) if (["working", "checking"].includes(r.state)) { r.state = "error"; r.error = "The server restarted while this run was in progress."; }
let saveT;
const save = () => { clearTimeout(saveT); saveT = setTimeout(() => { try { mkdirSync(dirname(STATE_FILE), { recursive: true }); writeFileSync(STATE_FILE, JSON.stringify(runs)); } catch {} }, 100); };

function findIssue(id) {
  const dir = join(HERE, "issues");
  if (!existsSync(dir)) return null;
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".md"))) {
    const m = readFileSync(join(dir, f), "utf8").match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
    if (!m) continue;
    const lines = m[1].split("\n").map((l) => l.trim());
    if (lines.includes(`id: ${id}`)) return { title: (lines.find((l) => l.startsWith("title:")) ?? `title: ${id}`).slice(6).trim(), body: m[2].trim() };
  }
  return null;
}

const prompt = (run, branch) => `You are working in a git worktree of this repository, on branch ${branch}. Implement this issue.

Issue ${run.id}: ${run.title}

${run.body || "(no description)"}

Rules:
- Make the smallest change that resolves the issue. Do not touch .github/, docs/gel.json or package.json scripts.
- Commit your work with git on this branch. Do not push. Do not create other branches.
- When finished, print a one-paragraph summary of what you changed.`;

function push(run, chunk) {
  for (const line of String(chunk).split("\n")) if (line.trim()) run.log.push(line.slice(0, 300));
  run.log = run.log.slice(-200); save();
}

function startRun(id, title, body) {
  const hex = randomBytes(3).toString("hex");
  const branch = `agent/${id.toLowerCase()}-${hex}`;
  const wt = join(WORK, `${id}-${hex}`);
  mkdirSync(WORK, { recursive: true });
  const base = git(REPO, "rev-parse", "HEAD");
  git(REPO, "worktree", "add", "-b", branch, wt, base);
  const run = { id, title, body, state: "working", branch, worktree: wt, base, startedAt: Date.now(), log: [], guards: [], failed: [], files: 0, diffstat: "", error: "" };
  runs[id] = run; save();
  const args = ["-p", prompt(run, branch), "--permission-mode", "acceptEdits", "--allowedTools", ALLOWED, "--max-turns", "20"];
  const child = spawn(AGENT_BIN, args, { cwd: wt, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, BOARD_GIT: GIT } });
  children.set(id, child);
  child.stdout.on("data", (d) => push(run, d));
  child.stderr.on("data", (d) => push(run, d));
  const timer = setTimeout(() => { run.timedOut = true; child.kill("SIGTERM"); }, MAX_MS);
  child.on("error", (e) => { clearTimeout(timer); children.delete(id); run.state = "error"; run.error = `Could not start the agent: ${e.message}`; save(); });
  child.on("close", (code) => {
    clearTimeout(timer); children.delete(id);
    if (run.cancelled) { run.state = "error"; run.error = "Cancelled."; return save(); }
    if (run.timedOut) { run.state = "error"; run.error = `The agent ran longer than ${Math.round(MAX_MS / 60000)} minutes and was stopped.`; return save(); }
    if (code !== 0) { run.state = "error"; run.error = `The agent exited with code ${code}. ${run.log.slice(-3).join(" ")}`.slice(0, 400); return save(); }
    check(run);
  });
  return run;
}

function check(run) {
  const wt = run.worktree;
  try {
    if (git(wt, "status", "--porcelain")) { git(wt, "add", "-A"); git(wt, "-c", "user.name=board-agent", "-c", "user.email=board-agent@localhost", "commit", "-qm", `chore(${run.id}): agent changes`); }
    if (git(wt, "rev-parse", "HEAD") === run.base) { run.state = "fail"; run.noedit = true; run.error = "The agent made no changes."; return save(); }
    run.files = git(wt, "diff", "--name-only", `${run.base}..HEAD`).split("\n").filter(Boolean).length;
    run.diffstat = git(wt, "diff", "--stat", `${run.base}..HEAD`).split("\n").pop();
  } catch (e) { run.state = "error"; run.error = `git failed: ${String(e.stderr || e.message).slice(0, 200)}`; return save(); }
  run.state = "checking"; save();
  const rec = join(WORK, `${run.id}-${run.branch.split("-").pop()}-record.jsonl`);
  const gel = spawn(process.execPath, [GEL_BIN, "run", "--root", wt, "--base", run.base, "--record", rec], { stdio: ["ignore", "pipe", "pipe"] });
  gel.stdout.on("data", (d) => push(run, d)); gel.stderr.on("data", (d) => push(run, d));
  gel.on("close", (code) => {
    try {
      if (code === 2) throw new Error("gel crashed");
      const last = readFileSync(rec, "utf8").trim().split("\n").pop();
      const record = JSON.parse(last);
      run.guards = record.results;
      run.failed = GATE.filter((g) => record.results.find((r) => r.guard === g)?.pass === false);
      run.state = run.failed.length ? "fail" : "pass";
    } catch (e) { run.state = "error"; run.error = `GEL did not produce a result: ${e.message}`; }
    save();
  });
}

// ---- actions mode: dispatch the workflow, find its run by request id, read the result artifact ----
const ghRun = (...a) => new Promise((ok, no) => execFile(GH, a, { cwd: REPO, encoding: "utf8", timeout: 60000 }, (e, out, err) => (e ? no(new Error(String(err || e.message).slice(0, 300))) : ok(out.trim()))));
const pollers = new Map();
const stopPoll = (id) => { clearInterval(pollers.get(id)); pollers.delete(id); };

function startActionsRun(id, title, body) {
  const request = randomBytes(4).toString("hex");
  const run = { id, title, body, mode: "actions", state: "working", request, branch: `agent/${id.toLowerCase()}-${request}`, startedAt: Date.now(), log: ["Dispatching the board-agent workflow."], guards: [], failed: [], files: 0, diffstat: "", error: "", prUrl: "", runUrl: "" };
  runs[id] = run; save();
  ghRun("workflow", "run", WORKFLOW, "--ref", REF, "-f", `issue_id=${id}`, "-f", `title=${title}`, "-f", `body=${body}`, "-f", `request_id=${request}`, "-f", `engine=${ENGINE}`)
    .then(() => { push(run, "Workflow dispatched. Waiting for the run to start."); const t = setInterval(() => pollRun(run), POLL_MS); t.unref?.(); pollers.set(id, t); })
    .catch((e) => { run.state = "error"; run.error = `Could not dispatch the workflow: ${e.message}`; save(); });
  return run;
}

async function pollRun(run) {
  if (run.polling) return;
  run.polling = true;
  try {
    if (run.cancelled) { stopPoll(run.id); run.state = "error"; run.error = "Cancelled."; return save(); }
    const list = JSON.parse(await ghRun("run", "list", "--workflow", WORKFLOW, "--json", "databaseId,displayTitle,status,conclusion,url", "--limit", "30"));
    const m = list.find((r) => String(r.displayTitle).includes(run.request));
    if (!m) { if (Date.now() - run.startedAt > 120000) { stopPoll(run.id); run.state = "error"; run.error = "No workflow run appeared within two minutes. Is board-agent.yml on the default branch?"; } return save(); }
    run.runId = m.databaseId; run.runUrl = m.url;
    if (m.status !== "completed") { if (Date.now() - run.startedAt > MAX_MS * 2) { stopPoll(run.id); run.state = "error"; run.error = "The workflow run took too long."; } return save(); }
    stopPoll(run.id); run.state = "checking"; save();
    const dir = join(WORK, `${run.id}-${run.request}-result`);
    mkdirSync(dir, { recursive: true });
    try { await ghRun("run", "download", String(m.databaseId), "-n", `board-result-${run.request}`, "-D", dir); } catch { /* handled below */ }
    const file = join(dir, "result.json");
    if (!existsSync(file)) { run.state = "error"; run.error = `The workflow ended (${m.conclusion}) without a result. See ${m.url}`; return save(); }
    const r = JSON.parse(readFileSync(file, "utf8"));
    run.guards = Array.isArray(r.guards) ? r.guards : []; run.failed = Array.isArray(r.failed) ? r.failed : []; run.files = Number(r.files) || 0; run.prUrl = String(r.prUrl ?? "");
    if (r.state === "nochange") { run.state = "fail"; run.noedit = true; run.error = "The agent made no changes."; }
    else if (r.state === "pass" || r.state === "fail") run.state = r.state;
    else { run.state = "error"; run.error = String(r.error ?? "The workflow reported an error.").slice(0, 300); }
    save();
  } catch (e) { run.log.push(`poll failed: ${e.message}`.slice(0, 300)); save(); }
  finally { run.polling = false; }
}

const trimmed = (r) => ({ ...r, body: undefined, polling: undefined, log: r.log.slice(-30) });
function send(res, code, obj) { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(obj)); }

export const server = http.createServer((req, res) => {
  const host = (req.headers.host ?? "").replace(/:\d+$/, "");
  if (!["localhost", "127.0.0.1"].includes(host)) return send(res, 403, { error: "bad host" });
  if (req.headers.origin && !ORIGINS.includes(req.headers.origin)) return send(res, 403, { error: "bad origin" });
  const path = (req.url ?? "").split("?")[0];
  if (req.method === "GET" && path === "/api/health") return send(res, 200, { ok: true, mode: MODE, agent: AGENT_BIN.endsWith("/claude") || AGENT_BIN === "claude" ? "claude" : "custom", gate: GATE });
  if (req.method === "GET" && path === "/api/runs") return send(res, 200, Object.values(runs).map(trimmed));
  if (req.method === "POST" && ["/api/assign", "/api/cancel"].includes(path)) {
    if (req.headers["x-board"] !== "1") return send(res, 403, { error: "missing x-board header" });
    let raw = "";
    req.on("data", (d) => { raw += d; if (raw.length > 20000) req.destroy(); });
    req.on("end", () => {
      let b; try { b = JSON.parse(raw || "{}"); } catch { return send(res, 400, { error: "bad json" }); }
      if (!/^ENG-\d{1,6}$/.test(String(b.id))) return send(res, 400, { error: "bad issue id" });
      if (path === "/api/cancel") {
        const cur = runs[b.id];
        if (cur?.mode === "actions" && cur.state === "working") { cur.cancelled = true; if (cur.runId) ghRun("run", "cancel", String(cur.runId)).catch(() => {}); return send(res, 200, { ok: true }); }
        const c = children.get(b.id); if (!c) return send(res, 404, { error: "no running agent", code: "not_found", hint: "Start a run from the board for this issue first." });
        runs[b.id].cancelled = true; c.kill("SIGTERM"); return send(res, 200, { ok: true });
      }
      if (runs[b.id] && ["working", "checking"].includes(runs[b.id].state)) return send(res, 409, { error: "already running" });
      const file = findIssue(b.id);
      const title = String(file?.title ?? b.title ?? "").slice(0, 200), body = String(file?.body ?? b.body ?? "").slice(0, 4000);
      if (!title) return send(res, 400, { error: "no title" });
      if (MODE === "actions" && ENGINE === "inference") {
        let tracked = []; try { tracked = git(REPO, "ls-files").split("\n").filter(Boolean); } catch { /* no git: let the run decide */ }
        if (tracked.length && !namesFile(tracked, `${title}\n${body}`)) return send(res, 422, { error: "This issue names no file. The inference agent only edits files the issue names, for example: In board/README.md, change X to Y." });
      }
      try { send(res, 202, trimmed((MODE === "actions" ? startActionsRun : startRun)(b.id, title, body))); } catch (e) { send(res, 500, { error: `could not start: ${String(e.stderr || e.message).slice(0, 200)}` }); }
    });
    return;
  }
  send(res, 404, { error: "not found", code: "not_found", hint: "See board/README.md for the board's routes." });
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  server.listen(PORT, "127.0.0.1", () => console.log(`board api on http://127.0.0.1:${PORT} (mode: ${MODE}, agent: ${AGENT_BIN}, repo: ${REPO})`));
  if (process.argv.includes("--vite")) {
    const vite = spawn(join(HERE, "node_modules/.bin/vite"), ["--port", "5173"], { stdio: "inherit", cwd: HERE });
    const stop = () => { vite.kill(); for (const c of children.values()) c.kill(); process.exit(0); };
    process.on("SIGTERM", stop); process.on("SIGINT", stop); vite.on("close", stop);
  }
}
