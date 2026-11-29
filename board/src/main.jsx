import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import "./styles.css";
import { Theme } from "@astryxdesign/core/theme";
import { neutralTheme } from "@astryxdesign/theme-neutral/built";
import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { Kbd } from "@astryxdesign/core/Kbd";
import { StatusDot } from "@astryxdesign/core/StatusDot";
import { Text } from "@astryxdesign/core/Text";
import { Heading } from "@astryxdesign/core/Heading";
import seed from "./issues.json";

const t0 = performance.now();
const SELFTEST = location.search.includes("selftest");
const DELAY = SELFTEST ? 150 : 1800; // the agent run is simulated in this demo
const STATUSES = ["backlog", "todo", "doing", "review", "done"];
const DOT = { backlog: "neutral", todo: "neutral", doing: "warning", review: "accent", done: "success" };
const PRIO = { urgent: "error", high: "warning", medium: "info", low: "neutral" };
const GUARDS = ["secret-scan", "pinned-actions", "workflow-permissions", "tests-with-change", "done-without-green"];
const FILTERS = { all: "All issues", active: "Active", backlog: "Backlog", done: "Done" };
// clickable non-button elements: reachable by keyboard (Tab, Enter, Space) as well as by mouse
const press = (fn) => ({ role: "button", tabIndex: 0, onClick: fn, onKeyDown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fn(); } } });
const prOf = (id) => 40 + Number(id.replace(/\D/g, ""));

// ---- store: one module-level state, so key handlers always see the latest value ----
function load() {
  let saved = null;
  if (!SELFTEST) try { saved = JSON.parse(localStorage.getItem("board-v1")); } catch {}
  const base = seed.map((i) => ({
    ...i, gelFails: i.gel_fails || "", agent: i.status === "done" ? "pass" : "idle", pr: i.status === "done" ? prOf(i.id) : null,
  }));
  const issues = saved?.issues ?? base;
  return { issues, selId: null, view: "list", filter: "all", palette: false, creating: false, toast: "", blocked: 0, real: false, gate: [] };
}
let state = load();
const subs = new Set();
const set = (fn) => {
  state = fn(state);
  if (!SELFTEST) try { localStorage.setItem("board-v1", JSON.stringify({ issues: state.issues })); } catch {}
  subs.forEach((f) => f());
};
const useStore = () => {
  const [, f] = useState(0);
  useEffect(() => { const s = () => f((x) => x + 1); subs.add(s); return () => subs.delete(s); }, []);
  return state;
};

const visible = (s) =>
  s.issues
    .filter((i) => ({ all: true, active: ["doing", "review"].includes(i.status), backlog: ["backlog", "todo"].includes(i.status), done: i.status === "done" })[s.filter])
    .sort((a, b) => STATUSES.indexOf(a.status) - STATUSES.indexOf(b.status) || a.id.localeCompare(b.id, undefined, { numeric: true }));
const selected = () => state.issues.find((i) => i.id === (state.selId ?? visible(state)[0]?.id));
const patch = (id, p) => set((s) => ({ ...s, issues: s.issues.map((i) => (i.id === id ? { ...i, ...p } : i)) }));
function toast(m) { set((s) => ({ ...s, toast: m })); clearTimeout(toast.t); toast.t = setTimeout(() => set((s) => ({ ...s, toast: "" })), 2600); }

function move(d) {
  const v = visible(state); if (!v.length) return;
  const cur = Math.max(0, v.findIndex((x) => x.id === (state.selId ?? v[0].id)));
  set((s) => ({ ...s, selId: v[Math.min(v.length - 1, Math.max(0, cur + d))].id }));
}
function assign() {
  const i = selected(); if (!i) return;
  if (["working", "checking"].includes(i.agent)) return toast(`${i.id}: the agent is already running`);
  if (i.status === "done") return toast(`${i.id} is already done`);
  if (state.real) {
    patch(i.id, { status: "doing", agent: "working", run: null });
    API("/assign", { method: "POST", body: JSON.stringify({ id: i.id, title: i.title, body: i.body }) })
      .then(async (r) => {
        if (r.ok) return poll();
        const e = await r.json().catch(() => ({}));
        patch(i.id, { agent: "fail", run: { error: e.error || "The API refused the run", guards: [], log: [] } });
        toast(`Agent not started: ${e.error || r.status}`);
      })
      .catch(() => patch(i.id, { agent: "fail", run: { error: "The API is not reachable", guards: [], log: [] } }));
    return;
  }
  patch(i.id, { status: "doing", agent: "working", pr: null });
  setTimeout(() => patch(i.id, { agent: "checking", status: "review", pr: prOf(i.id) }), DELAY);
  setTimeout(() => patch(i.id, { agent: i.gelFails ? "fail" : "pass" }), DELAY * 2);
}
function close() {
  const i = selected(); if (!i) return;
  if (i.status === "done") return toast(`${i.id} is already done`);
  const where = i.run?.branch || (i.pr ? `PR #${i.pr}` : "this run");
  if (i.agent === "pass") { patch(i.id, { status: "done" }); return toast(`${i.id} closed. GEL is green on ${where}`); }
  set((s) => ({ ...s, blocked: s.blocked + 1 }));
  const why = i.agent === "fail"
    ? (i.run?.failed?.length ? `${i.run.failed.join(", ")} failed` : i.run?.error || `${i.gelFails} failed`)
    : `${i.id} has no green GEL run yet. Press a to assign it to the agent.`;
  toast(`Blocked: ${why}`);
}
function advance() {
  const i = selected(); if (!i) return;
  const n = { backlog: "todo", todo: "doing", doing: "review" }[i.status];
  if (!n) return toast(i.status === "review" ? "Press d to close. It needs a green GEL run." : "Already done");
  patch(i.id, { status: n });
}
function create(title) {
  const t = title.trim(); if (!t) return;
  const id = "ENG-" + (Math.max(...state.issues.map((i) => Number(i.id.replace(/\D/g, "")))) + 1);
  set((s) => ({ ...s, creating: false, selId: id, issues: [...s.issues, { id, title: t, status: "todo", priority: "medium", body: "", gelFails: "", agent: "idle", pr: null }] }));
}
const setView = (v) => set((s) => ({ ...s, view: v }));
const setFilter = (f) => set((s) => ({ ...s, filter: f, selId: null }));

// ---- real agent: the local API (server.mjs) runs the agent in a git worktree and real GEL on its diff ----
const API = (path, opt = {}) => fetch("/api" + path, { ...opt, headers: { "content-type": "application/json", "x-board": "1" } });
const RUN_TO_AGENT = { working: "working", checking: "checking", pass: "pass", fail: "fail", error: "fail" };
function applyRuns(runs) {
  set((s) => ({ ...s, issues: s.issues.map((i) => {
    const r = runs.find((x) => x.id === i.id); if (!r) return i;
    const status = i.status === "done" ? "done" : r.state === "working" ? "doing" : "review";
    return { ...i, agent: RUN_TO_AGENT[r.state], status, pr: null, run: r };
  }) }));
}
let pollT;
async function poll() {
  clearTimeout(pollT);
  try {
    const runs = await (await API("/runs")).json();
    applyRuns(runs);
    if (runs.some((r) => ["working", "checking"].includes(r.state))) pollT = setTimeout(poll, 1500);
  } catch { /* the API went away: keep what we have */ }
}
async function detectReal() {
  if (SELFTEST) return;
  try { const h = await (await API("/health")).json(); if (h.ok) { set((s) => ({ ...s, real: true, gate: h.gate })); void poll(); } } catch { /* no API: simulated mode */ }
}

// ---- ui ----
function AgentChip({ i }) {
  if (i.agent === "working") return <Badge variant="purple" label="agent working" />;
  if (i.agent === "checking") return <Badge variant="blue" label={`GEL running${i.pr ? ` · PR #${i.pr}` : ""}`} />;
  if (i.agent === "pass") return <Badge variant="green" label={`GEL green${i.pr ? ` · PR #${i.pr}` : ""}`} />;
  if (i.agent === "fail") return <Badge variant="error" label={`GEL failed${i.pr ? ` · PR #${i.pr}` : ""}`} />;
  return null;
}

function Row({ i, isSel }) {
  return (
    <div className="row" data-card={i.id} data-selected={isSel} {...press(() => set((s) => ({ ...s, selId: i.id })))}>
      <StatusDot variant={DOT[i.status]} label={i.status} />
      <span className="id"><Text color="secondary">{i.id}</Text></span>
      <span className="title"><Text>{i.title}</Text></span>
      <AgentChip i={i} />
      <Badge variant={PRIO[i.priority]} label={i.priority} />
    </div>
  );
}

function ListView({ s, selId }) {
  const v = visible(s);
  return (
    <div className="list">
      {STATUSES.filter((st) => v.some((i) => i.status === st)).map((st) => (
        <div key={st}>
          <div className="group"><StatusDot variant={DOT[st]} label={st} /><Text weight="semibold">{st}</Text><Text color="secondary">{v.filter((i) => i.status === st).length}</Text></div>
          {v.filter((i) => i.status === st).map((i) => <Row key={i.id} i={i} isSel={i.id === selId} />)}
        </div>
      ))}
    </div>
  );
}

function BoardView({ s, selId }) {
  const v = visible(s);
  return (
    <div className="boardcols">
      {STATUSES.map((st) => (
        <div className="col" key={st}>
          <div className="group"><StatusDot variant={DOT[st]} label={st} /><Text weight="semibold">{st}</Text><Text color="secondary">{v.filter((i) => i.status === st).length}</Text></div>
          {v.filter((i) => i.status === st).map((i) => (
            <div className="card" key={i.id} data-card={i.id} data-selected={i.id === selId} {...press(() => set((x) => ({ ...x, selId: i.id })))}>
              <Text color="secondary">{i.id}</Text>
              <Text>{i.title}</Text>
              <div className="chips"><AgentChip i={i} /><Badge variant={PRIO[i.priority]} label={i.priority} /></div>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

function guardRows(i) {
  if (i.run?.guards?.length) {
    return i.run.guards.map((g) => {
      const gate = state.gate.includes(g.guard);
      return { name: g.guard, gate, st: g.pass ? "pass" : gate ? "fail" : "warn", note: g.pass ? "pass" : `${g.findings} finding(s)` };
    });
  }
  const failed = i.agent === "fail" ? i.gelFails : null;
  return GUARDS.map((g) => {
    const st = i.agent === "pass" ? "pass" : failed === g ? "fail" : ["checking", "working"].includes(i.agent) ? "run" : i.agent === "fail" ? "pass" : "none";
    return { name: g, st, note: { pass: "pass", fail: "FAILED", run: "running", none: "not run" }[st] };
  });
}

function Detail({ i }) {
  if (!i) return <div className="detail" />;
  return (
    <div className="detail" data-detail={i.id}>
      <Text color="secondary">{i.id}</Text>
      <Heading level={2}>{i.title}</Heading>
      <div className="chips"><StatusDot variant={DOT[i.status]} label={i.status} /><Text>{i.status}</Text><Badge variant={PRIO[i.priority]} label={i.priority} /></div>
      <Text color="secondary">{i.body || "No description."}</Text>
      <Heading level={4}>Agent</Heading>
      <div className="chips">
        {i.agent === "idle" ? <Text color="secondary">Not assigned</Text> : <AgentChip i={i} />}
      </div>
      <div className="actions">
        <Button label="Assign to agent" variant="primary" onClick={assign} />
        <Button label="Mark done" variant="secondary" onClick={close} />
      </div>
      {i.run?.branch && (
        <>
          <Heading level={4}>Agent branch</Heading>
          <code className="mono">{i.run.branch}</code>
          {i.run.prUrl && /^https:\/\//.test(i.run.prUrl) && <Text><a href={i.run.prUrl} target="_blank" rel="noreferrer">Pull request</a>{i.run.runUrl && /^https:\/\//.test(i.run.runUrl) ? <> · <a href={i.run.runUrl} target="_blank" rel="noreferrer">Actions run</a></> : null}</Text>}
          <Text color="secondary">{i.run.files ? `${i.run.files} file(s) changed. ` : ""}{i.run.diffstat || ""}</Text>
        </>
      )}
      {i.run?.error && <Text color="secondary">{i.run.error}</Text>}
      <Heading level={4}>GEL guards</Heading>
      <div className="guards">
        {guardRows(i).map((g) => (
          <div className="guard" key={g.name}>
            <StatusDot variant={{ pass: "success", fail: "error", warn: "warning", run: "warning", none: "neutral" }[g.st]} label={g.st} />
            <Text>{g.name}{g.gate ? " (gate)" : ""}</Text><Text color="secondary">{g.note}</Text>
          </div>
        ))}
      </div>
      {i.run?.guards?.filter((g) => !g.pass).flatMap((g) => g.top.slice(0, 3).map((f) => <Text color="secondary" key={g.guard + f.file + f.line}>{g.guard}: {f.file}{f.line ? `:${f.line}` : ""} {f.message}</Text>))}
      {i.run?.log?.length > 0 && <details><summary>Agent log</summary><pre className="log">{i.run.log.slice(-15).join("\n")}</pre></details>}
      <Text color="secondary">{state.real
        ? "Real agent: it works in its own git worktree and never pushes. The issue closes only if secret-scan, pinned-actions and workflow-permissions pass on its diff."
        : "The agent run is simulated (start the API with bun run dev for a real one). The gate is real: an issue closes only after a green GEL run."}</Text>
    </div>
  );
}

function Palette() {
  const [q, setQ] = useState("");
  const [idx, setIdx] = useState(0);
  const ref = useRef(null);
  useEffect(() => ref.current?.focus(), []);
  const run = (f) => () => { set((s) => ({ ...s, palette: false })); f(); };
  const items = [
    { label: "Assign to agent", keys: "a", run: run(assign) },
    { label: "Mark done", keys: "d", run: run(close) },
    { label: "Create issue", keys: "c", run: run(() => set((s) => ({ ...s, creating: true }))) },
    { label: "Switch to board view", keys: "v", run: run(() => setView("board")) },
    { label: "Switch to list view", keys: "v", run: run(() => setView("list")) },
    ...Object.entries(FILTERS).map(([k, l]) => ({ label: `Show: ${l}`, run: run(() => setFilter(k)) })),
    ...state.issues.map((i) => ({ label: `${i.id}  ${i.title}`, run: run(() => set((s) => ({ ...s, filter: "all", selId: i.id }))) })),
  ].filter((x) => x.label.toLowerCase().includes(q.toLowerCase())).slice(0, 9);
  const onKey = (e) => {
    if (e.key === "Escape") set((s) => ({ ...s, palette: false }));
    else if (e.key === "ArrowDown") { e.preventDefault(); setIdx((x) => Math.min(x + 1, items.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setIdx((x) => Math.max(x - 1, 0)); }
    else if (e.key === "Enter") items[idx]?.run();
  };
  return (
    <div className="overlay" role="presentation" onClick={() => set((s) => ({ ...s, palette: false }))}>
      <div className="palette" role="presentation" onClick={(e) => e.stopPropagation()}>
        <input ref={ref} value={q} placeholder="Type a command or search issues" onChange={(e) => { setQ(e.target.value); setIdx(0); }} onKeyDown={onKey} />
        {items.map((x, n) => (
          <div key={x.label} className="pitem" data-active={n === idx} {...press(x.run)}><Text>{x.label}</Text>{x.keys && <Kbd keys={x.keys} />}</div>
        ))}
      </div>
    </div>
  );
}

function Create() {
  const ref = useRef(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <div className="create">
      <input ref={ref} placeholder="Issue title, then Enter" onKeyDown={(e) => {
        if (e.key === "Enter") create(e.target.value);
        if (e.key === "Escape") set((s) => ({ ...s, creating: false }));
      }} />
    </div>
  );
}

function App() {
  const s = useStore();
  const cur = selected();
  const selId = cur?.id;
  useEffect(() => {
    window.__board = { get: () => state };
    const on = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") { e.preventDefault(); set((x) => ({ ...x, palette: !x.palette })); return; }
      if (state.palette || state.creating || e.target.tagName === "INPUT") return;
      const k = { j: () => move(1), k: () => move(-1), a: assign, d: close, s: advance, c: () => set((x) => ({ ...x, creating: true })), v: () => setView(state.view === "list" ? "board" : "list") }[e.key];
      if (k) { e.preventDefault(); k(); }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);
  const counts = (f) => s.issues.filter((i) => ({ all: true, active: ["doing", "review"].includes(i.status), backlog: ["backlog", "todo"].includes(i.status), done: i.status === "done" })[f]).length;
  return (
    <div className="app" data-blocked={s.blocked}>
      <nav className="side">
        <Heading level={4}>GEL board</Heading>
        <Button label="New issue" variant="secondary" onClick={() => set((x) => ({ ...x, creating: true }))} />
        {Object.entries(FILTERS).map(([k, l]) => (
          <div key={k} className="nav" data-active={s.filter === k} {...press(() => setFilter(k))}><Text>{l}</Text><Text color="secondary">{counts(k)}</Text></div>
        ))}
        <div className="spacer" />
        <Badge variant={s.real ? "green" : "neutral"} label={s.real ? "Real agent: claude" : "Simulated agent"} />
        <div className="hints">
          {[["j / k", "move"], ["a", "assign to agent"], ["d", "mark done"], ["s", "next status"], ["c", "create"], ["v", "list / board"]].map(([k, l]) => (
            <div key={l} className="hint"><Kbd keys={k.replace(" / ", "/")} /><Text color="secondary">{l}</Text></div>
          ))}
          <div className="hint"><Kbd keys="mod+k" /><Text color="secondary">command palette</Text></div>
        </div>
      </nav>
      <main className="main">
        <div className="bar">
          <Heading level={3}>{FILTERS[s.filter]}</Heading>
          <div className="seg">
            <Button label="List" variant={s.view === "list" ? "secondary" : "ghost"} onClick={() => setView("list")} />
            <Button label="Board" variant={s.view === "board" ? "secondary" : "ghost"} onClick={() => setView("board")} />
          </div>
        </div>
        {s.creating && <Create />}
        {s.view === "list" ? <ListView s={s} selId={selId} /> : <BoardView s={s} selId={selId} />}
      </main>
      <Detail i={cur} />
      {s.palette && <Palette />}
      {s.toast && <div className="toast" data-toast>{s.toast}</div>}
    </div>
  );
}

// render synchronously so the first paint exists when the script ends and the time is measured on it
const root = createRoot(document.getElementById("root"));
flushSync(() => root.render(<Theme theme={neutralTheme}><App /></Theme>));
document.documentElement.dataset.renderMs = String(Math.round(performance.now() - t0));
void detectReal();

if (SELFTEST) {
  const press = (k) => window.dispatchEvent(new KeyboardEvent("keydown", { key: k }));
  const out = {};
  setTimeout(() => {
    for (let n = 0; n < 30 && state.selId !== "ENG-2"; n++) press("j"); // j walks the list until ENG-2 is selected
    press("j"); press("k");                            // and k undoes a j
    out.select = state.selId === "ENG-2";
    press("d");                                        // no green GEL run yet: must be blocked
    out.gate = state.issues.find((i) => i.id === "ENG-2").status !== "done" && state.blocked === 1;
    press("a");                                        // assign to the agent
    out.assign = state.issues.find((i) => i.id === "ENG-2").agent === "working";
    setTimeout(() => {
      press("d");                                      // GEL is green now: closes
      out.close = state.issues.find((i) => i.id === "ENG-2").status === "done";
      press("j"); press("c");                          // create flow opens
      out.create = state.creating === true;
      set((x) => ({ ...x, creating: false }));
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "k", metaKey: true }));
      out.palette = state.palette === true;
      set((x) => ({ ...x, palette: false }));
      press("v");
      out.view = state.view === "board";
      document.documentElement.dataset.shortcuts = Object.values(out).every(Boolean) ? "ok" : "fail:" + Object.entries(out).filter(([, v]) => !v).map(([k]) => k).join(",");
    }, DELAY * 3);
  }, 100);
}
