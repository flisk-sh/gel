// The five jams of 2026-12-24, replayed against the ledger (docs/adr/0053). Nobody asks it anything: events come in as they did, its own
// alarm fires, and real commands go to a small imitation of GitHub. Each jam must be noticed and repaired, or reach the owner's inbox.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Ledger } from "../ledger/engine.mjs";
import { carryOut, githubClient, runEvent } from "../ledger/hands.mjs";
import { DAY, REPAIRS } from "../ledger/kinds.mjs";
import { nodeStore } from "../ledger/node-store.mjs";
import { page } from "../ledger/page.mjs";

const MIN = 60_000;
const T = (hm, day = 24) => Date.parse(`2026-12-${day}T${hm}:00Z`);
const HOME = "flisk-sh/gel", MERGE = "merge-green.yml", BEAT = "heartbeat.yml";
const ALL = ["timer", "run", "thread", "check", "approval"];

/** GitHub as far as the ledger touches it: workflows with one slot and one place in line, where a new run pushes out the waiting one. */
class World {
  constructor(start, { act = ALL, loses = () => false, deaf = false } = {}) {
    Object.assign(this, { now: start, runs: [], comments: [], calls: [], turnedOff: new Set(), prs: { 12: "open" }, loses, deaf, nextId: 1000 });
    this.ledger = new Ledger(nodeStore(), { act });
    this.github = githubClient({ token: "t", fetcher: async (url, o) => this.answer(o.method, new URL(url).pathname.slice(1), o.body && JSON.parse(o.body)) });
  }
  tell(run) {
    const e = runEvent(run, { partial: "workflow_run", jobStart: run.job });
    if (!this.loses(e, run)) this.ledger.apply(e, this.now);
    if (run.path.endsWith(MERGE) && run.status === "in_progress" && run.event !== "workflow_run") this.send({ id: `full ${run.id}`, type: "timer.fired", timer: "full merge run", repo: HOME, workflow: MERGE, partial: "workflow_run", every: 15 * MIN, grace: 20 * MIN });
  }
  send(e) { return this.ledger.apply({ public: true, ...e }, this.now); }
  end(run, conclusion) { Object.assign(run, { status: "completed", conclusion, updated_at: new Date(this.now).toISOString() }); this.tell(run); this.fill(run.path); }
  fill(path) {
    const mine = this.runs.filter((r) => r.path === path);
    if (mine.some((r) => r.status === "in_progress")) return;
    const next = mine.find((r) => r.status === "pending");
    if (next) { Object.assign(next, { status: "in_progress", job: new Date(this.now).toISOString() }); this.tell(next); }
  }
  start(file, { event = "workflow_dispatch", takes = 32 } = {}) {
    const at = new Date(this.now).toISOString(), path = `.github/workflows/${file}`;
    const run = { id: this.nextId++, run_attempt: 1, event, status: "pending", conclusion: null, path, name: file, html_url: `https://github.com/${HOME}/actions/runs/1`, created_at: at, updated_at: at, repository: { full_name: HOME, private: false }, takes };
    const waiting = this.runs.find((r) => r.path === path && r.status === "pending");
    this.runs.push(run);
    if (waiting) this.end(waiting, "cancelled");
    if (run.status === "pending") this.tell(run);
    this.fill(path);
    return run;
  }
  answer(method, path, body) {
    this.calls.push(`${method} ${path}`);
    const ok = (x, status = 200) => new Response(x === null ? null : JSON.stringify(x), { status });
    let m;
    if (path === `repos/${HOME}`) return ok({ default_branch: "main" });
    if ((m = path.match(/actions\/workflows\/([\w.-]+)\/runs$/))) return ok({ workflow_runs: this.runs.filter((r) => r.path.endsWith(m[1])).reverse() });
    if ((m = path.match(/actions\/workflows\/([\w.-]+)\/dispatches$/))) { this.start(m[1]); return ok(null, 204); }
    if ((m = path.match(/actions\/workflows\/([\w.-]+)$/))) return ok({ state: this.turnedOff.has(m[1]) ? "disabled_manually" : "active" });
    if ((m = path.match(/actions\/runs\/(\d+)\/(cancel|force-cancel)$/))) { const r = this.runs.find((x) => x.id === Number(m[1])); if (!this.deaf || (m[2] === "force-cancel" && this.deaf !== "always")) this.end(r, "cancelled"); return ok({}, 202); }
    if ((m = path.match(/actions\/runs\/(\d+)$/))) return ok(this.runs.find((x) => x.id === Number(m[1])));
    if ((m = path.match(/pulls\/(\d+)$/))) return ok({ state: this.prs[m[1]] ?? "closed", merged_at: null });
    if ((m = path.match(/issues\/(\d+)\/comments$/))) { this.comments.push({ pr: Number(m[1]), body: body.body }); return ok({}, 201); }
    return ok({}, 404);
  }
  /** Time passes. `each` runs every minute and plays the part of everything but the ledger. */
  async until(end, each = () => {}) {
    for (; this.now <= end; this.now += MIN) {
      for (const r of this.runs) if (r.status === "in_progress" && this.now - Date.parse(r.job) >= r.takes * MIN) this.end(r, "success");
      each(this);
      const next = this.ledger.next();
      if (next !== null && next <= this.now) this.ledger.tick(this.now);
      for (const c of this.ledger.take(this.now)) {
        const { events, ...out } = await carryOut(c, this.github);
        for (const e of events) this.ledger.apply(e, this.now);
        this.ledger.report(this.now, { key: c.key, ...out });
      }
    }
  }
  log = (what) => this.ledger.audit().filter((a) => a.what.includes(what));
}
const good = (w, after) => w.runs.filter((r) => r.path.endsWith(MERGE) && r.event !== "workflow_run" && r.conclusion === "success" && Date.parse(r.created_at) >= after);

test("jam 1, the dead timer: no beat starts the merge job, and the ledger starts it", async () => {
  const w = new World(T("20:00"));
  w.start(MERGE);
  // gel stays busy: runs for gel alone come and go, which is what hid the dead timer that evening
  await w.until(T("22:00"), ({ now }) => { if (now % (25 * MIN) === 0 && now > T("20:35")) w.start(MERGE, { event: "workflow_run", takes: 3 }); });
  assert.equal(w.log("timer late: start")[0].at, T("20:35"), "noticed when the beat was due, 15 minutes and 20 of grace");
  assert.ok(good(w, T("20:35")).length >= 1);
  assert.deepEqual(w.ledger.inbox(), []);
});

test("jam 2, the hung run: it is cancelled and its work is started again", async () => {
  const w = new World(T("23:00"));
  w.start(MERGE, { takes: 9999 });
  await w.until(T("00:30", 25));
  assert.equal(w.log("run hung: cancel")[0].at, T("23:40"));
  assert.ok(good(w, T("23:35")).length >= 1, "another run did the work");
  assert.deepEqual(w.ledger.inbox(), []);
});

test("jam 2, a hung run that does not listen is cancelled by force, and then given to the owner", async () => {
  const w = new World(T("23:00"), { deaf: true });
  w.start(MERGE, { takes: 9999 });
  await w.until(T("00:30", 25));
  assert.equal(w.log("run hung: force-cancel").length, 1);
  assert.ok(good(w, T("23:40")).length >= 1);

  const worse = new World(T("23:00"), { deaf: "always" });
  worse.start(MERGE, { takes: 9999 });
  await worse.until(T("00:30", 25));
  assert.match(worse.ledger.inbox().find((i) => i.record.startsWith("run:")).title, /run hung, and the repair did not help/);
});

test("jam 3, the run pushed out of the line: its work is started again, once", async () => {
  // 23:22 a long run has the slot. 23:47 a full run gets in line. 23:50 a run for gel alone pushes it out (#652).
  const w = new World(T("23:22"));
  w.start(MERGE, { event: "workflow_run", takes: 30 });
  let lost;
  await w.until(T("00:28", 25), ({ now }) => {
    if (now === T("23:47")) lost = w.start(MERGE);
    if (now === T("23:50")) w.start(MERGE, { event: "workflow_run", takes: 3 });
  });
  assert.equal(lost.conclusion, "cancelled");
  assert.equal(w.log("run lost: start")[0].at, T("23:52"), "noticed as soon as it is clear that no other run does the work");
  assert.equal(w.calls.filter((c) => c.endsWith("/dispatches")).length, 1);
  assert.equal(good(w, T("23:50")).length, 1);
  assert.equal(w.ledger.get(`run:${lost.id}.1`).state, "done");
  assert.deepEqual(w.ledger.inbox(), []);
});

test("jam 3, work that is pushed out again and again goes to the owner instead of round and round", async () => {
  const w = new World(T("20:00"));
  w.start(MERGE, { event: "workflow_run", takes: 9000 });
  w.ledger.act.delete("timer");
  await w.until(T("22:00"), () => {
    const full = w.runs.find((r) => r.status === "pending" && r.event !== "workflow_run");
    if (full || w.runs.length === 1) { if (!full) w.start(MERGE); w.start(MERGE, { event: "workflow_run", takes: 3 }); }
  });
  assert.equal(w.calls.filter((c) => c.endsWith("/dispatches")).length, 3);
  assert.equal(w.ledger.inbox().filter((i) => /run lost/.test(i.title)).length, 1);
});

test("jam 4, the moved conversation: it is told once, at its new place, what it left behind", async () => {
  const w = new World(T("22:00"));
  for (const name of ["morning report", "check the deploy"]) w.send({ id: `arm ${name}`, type: "check.armed", thread: "thread:old", name, due: T("23:30") });
  w.send({ id: "move", type: "thread.moved", thread: "thread:old", to: "thread:new", wake: { repo: HOME, pr: 12 } });
  await w.until(T("23:00"), ({ now }) => {
    if (now === T("22:05")) for (const name of ["morning report", "check the deploy"]) w.send({ id: `again ${name}`, type: "check.armed", thread: "thread:new", name, due: T("23:30") });
    if (now === T("22:06")) w.send({ id: "stop", type: "thread.stopped", thread: "thread:new", waits_on: "its scheduled checks", until: T("23:59") });
  });
  assert.equal(w.comments.length, 1);
  assert.match(w.comments[0].body, /2 scheduled checks stayed behind[^]*- morning report\n- check the deploy/);
  assert.equal(w.ledger.where("kind = 'check' AND state = 'orphaned'").length, 0);
  assert.deepEqual(w.ledger.inbox(), []);
});

test("jam 4, a moved conversation nobody can wake: the owner hears of it", async () => {
  const w = new World(T("22:00"));
  w.send({ id: "arm", type: "check.armed", thread: "thread:old", name: "morning report", due: T("23:30") });
  w.send({ id: "move", type: "thread.moved", thread: "thread:old", to: "thread:new", url: "https://claude.ai/code/x" });
  await w.until(T("22:10"));
  assert.match(w.ledger.inbox()[0].title, /morning report: check left behind/);
});

test("jam 5, the expired link: a new one is asked for in time, and the owner never sees a dead link", async () => {
  const w = new World(T("22:00"));
  w.send({ id: "t", type: "thread.stopped", thread: "thread:a", waits_on: "the owner", until: T("12:00", 25), wake: { repo: HOME, pr: 12 } });
  const ask = { type: "approval.asked", approval: "release", thread: "thread:a", title: "Release 2.0", nothing: "It is not released.", where: "https://github.com/flisk-sh/gel" };
  w.send({ id: "ask 1", ...ask, link: "https://example.com/1", expires: T("00:00", 25) });
  await w.until(T("23:59"), ({ now }) => { if (now === T("23:33")) w.send({ id: "ask 2", ...ask, link: "https://example.com/2", expires: T("08:00", 25) }); });
  assert.equal(w.log("link expires: wake")[0].at, T("23:30"));
  assert.equal(w.comments.length, 1);
  assert.equal(w.ledger.inbox()[0].link, "https://example.com/2");

  // nobody makes a new one: the line stays, says so, and points to the page that always works
  await w.until(T("08:00", 25));
  const [line] = w.ledger.inbox();
  assert.deepEqual([line.title, line.link, line.expires], ["Release 2.0 (the link expired)", "https://github.com/flisk-sh/gel", undefined]);
  w.send({ id: "yes", type: "approval.answered", approval: "release" });
  assert.deepEqual(w.ledger.inbox(), []);
});

test("a normal evening: no repair, no message, an empty inbox", async () => {
  const w = new World(T("18:00"));
  await w.until(T("23:59"), ({ now }) => {
    if (now % (15 * MIN) === 0) w.start(MERGE);
    if (now % (45 * MIN) === 0) w.start(BEAT, { takes: 1 });
  });
  assert.deepEqual(w.log(": start").concat(w.log(": cancel"), w.log(": wake")).map((a) => a.what), []);
  assert.ok(!w.calls.some((c) => c.startsWith("POST")));
  assert.deepEqual(w.ledger.inbox(), []);
});

test("a lost event costs a look, not a wrong action", async () => {
  const w = new World(T("20:00"), { loses: (e, run) => run.id === 1000 && e.status === "completed" });
  w.ledger.act.delete("timer");
  w.start(MERGE);
  await w.until(T("21:00"));
  assert.ok(!w.calls.some((c) => /cancel/.test(c)));
  assert.equal(w.ledger.get("run:1000.1").state, "done");
  // the comparison finds what never arrived, and counts it
  const run = w.start(BEAT, { takes: 1 });
  w.ledger.sql("DELETE FROM records WHERE id = ?", `run:${run.id}.1`);
  w.send({ id: "cmp 1", type: "runs.compared", runs: [] });
  w.send({ id: "cmp 2", type: "runs.compared", runs: [{ ...runEvent(run, { jobStart: run.job }), quiet: false, at: w.now - 11 * MIN }] });
  assert.equal(w.ledger.health(w.now).missed_events, 1);
});

test("rules of the ledger itself", () => {
  const l = new Ledger(nodeStore(), { act: ALL }), now = T("20:00");
  assert.throws(() => l.put(now, { id: "x", kind: "thread", state: "waiting" }), /needs a deadline/);
  assert.throws(() => l.apply({ id: "1", type: "toString" }, now), /not an event/);
  const e = { id: "once", type: "thread.stopped", thread: "thread:a" };
  assert.equal(l.apply(e, now), true);
  assert.equal(l.apply(e, now), false);
  assert.equal(l.commands("queued").length, 1, "a thread that stops and waits for nothing is stuck at once");
  // whoever took a command and died does not keep it
  assert.equal(l.take(now).length, 1);
  assert.equal(l.take(now).length, 0);
  l.tick(now + 5 * MIN);
  assert.equal(l.take(now + 5 * MIN).length, 1);
  // an event that is refused leaves nothing behind
  assert.throws(() => l.apply({ id: "late", type: "approval.asked", approval: "z", title: "z", expires: now - 1 }, now));
  assert.equal(l.get("approval:z"), undefined);
  assert.equal(l.apply({ id: "late", type: "approval.asked", approval: "z", title: "z", link: "https://a.b", expires: now + DAY }, now), true);
  // a clock that runs ahead buys no time
  l.apply({ id: "ahead", type: "timer.fired", timer: "t", every: MIN, at: now + DAY }, now);
  assert.equal(l.get("timer:t").deadline, now + MIN);
});

test("report mode carries nothing out, and tells nobody", async () => {
  const w = new World(T("23:00"), { act: [] });
  w.start(MERGE, { takes: 9999 });
  await w.until(T("00:30", 25));
  assert.ok(w.log("report only: run hung, would cancel").length);
  assert.deepEqual([w.calls, w.ledger.inbox()], [[], []]);
});

test("the hands look before they act, and a workflow somebody turned off stays off", async () => {
  const w = new World(T("20:00"));
  const run = w.start(MERGE, { takes: 1 });
  w.end(run, "success");
  const cancel = await carryOut({ action: "cancel", args: { repo: HOME, run: `${run.id}.1` } }, w.github);
  assert.deepEqual([cancel.state, cancel.events[0].status], ["not needed", "completed"]);
  w.turnedOff.add(MERGE);
  assert.equal((await carryOut({ action: "start", args: { repo: HOME, workflow: MERGE } }, w.github)).state, "failed");
  assert.equal((await carryOut({ action: "start", args: { repo: HOME, workflow: "../x" } }, w.github)).state, "failed");
  assert.equal((await carryOut({ action: "wake", args: { repo: HOME, pr: 13 } }, w.github)).state, "failed");
  assert.equal((await carryOut({ action: "merge", args: { repo: HOME } }, w.github)).state, "failed");
  assert.ok(!w.calls.some((c) => c.startsWith("POST")));
});

test("the page names public work only, and escapes it", () => {
  const l = new Ledger(nodeStore(), { act: ALL }), now = T("20:00");
  l.apply({ id: "1", type: "check.armed", thread: "a", name: "<b>open</b>", due: now, public: true }, now);
  l.apply({ id: "2", type: "check.armed", thread: "a", name: "hidden thing", due: now }, now);
  l.apply({ id: "3", type: "approval.asked", approval: "p", title: "hidden plan", link: "https://a.b", expires: now + DAY }, now);
  const html = page(l, now);
  assert.match(html, /&#60;b&#62;open/);
  assert.doesNotMatch(html, /hidden (thing|plan)|<b>/);
  assert.match(html, /And 2 in private work/);
  l.tick(now + 10 * MIN);
  assert.doesNotMatch(l.commands("queued").map((c) => c.args.text).join(), /hidden thing/);
});

test("every cause has a repair that the hands know", async () => {
  for (const { steps, first } of Object.values(REPAIRS)) {
    assert.ok(first > 0);
    for (const action of steps) assert.doesNotMatch((await carryOut({ action, args: {} }, async () => ({}))).result, /do not know/);
  }
});
