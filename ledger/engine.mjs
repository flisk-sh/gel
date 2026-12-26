// The ledger: one durable record for each piece of work, with what it waits for and until when (docs/adr/0053). Events change records.
// The only timer is the earliest deadline: next() says when, tick() handles it. The rules for each kind are in ledger/kinds.mjs.
//
// Storage is anything with sql(query, ...values) => rows and tx(fn): a Durable Object in ledger/worker.mjs, Node's SQLite in the tests.
// Nothing here reads a clock or calls a network. The caller passes `now`, so an evening can be replayed in a test.
import { AFTER_LIMIT, ALL_QUIET, BACK, CHAT_QUIET, DAY, ENDED, LEFT_ALONE, LIMIT_WINDOW, LINE_LIMIT, LOST_GRACE, MAX_CHAIN, PULL_LIMIT, REPAIRS, RUN_LIMIT, SIGNALS_PER_DAY, SIGNAL_QUIET, TOGETHER, TURN_LEASE, WAKES_PER_DAY, WAKE_SPREAD, covers, expire, inboxLine, pullState, renewAt, waitEnd, wakeText } from "./kinds.mjs";

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS records (id TEXT PRIMARY KEY, kind TEXT NOT NULL, state TEXT NOT NULL, owner TEXT, waits_on TEXT, deadline INTEGER,
    cause TEXT, attempt INTEGER NOT NULL DEFAULT 0, public INTEGER NOT NULL DEFAULT 0, data TEXT NOT NULL, version INTEGER NOT NULL, since INTEGER NOT NULL)`,
  "CREATE INDEX IF NOT EXISTS records_deadline ON records (deadline)",
  // Ended records stay for KEEP, and the account may read 5 million rows a day. So no question may walk through a whole table
  // (docs/adr/0053, tests/ledger-reads.test.mjs).
  "CREATE INDEX IF NOT EXISTS records_kind ON records (kind, state, since)",
  "CREATE INDEX IF NOT EXISTS records_open ON records (kind) WHERE deadline IS NOT NULL",
  "CREATE TABLE IF NOT EXISTS events (id TEXT PRIMARY KEY, at INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS audit (n INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, record TEXT, what TEXT NOT NULL)",
  `CREATE TABLE IF NOT EXISTS commands (key TEXT PRIMARY KEY, record TEXT NOT NULL, action TEXT NOT NULL, args TEXT NOT NULL, state TEXT NOT NULL,
    at INTEGER NOT NULL, lease INTEGER, result TEXT)`,
  "CREATE INDEX IF NOT EXISTS commands_state ON commands (state, at)",
  "CREATE INDEX IF NOT EXISTS commands_record ON commands (record, at)",
  "CREATE TABLE IF NOT EXISTS inbox (record TEXT PRIMARY KEY, at INTEGER NOT NULL, line TEXT NOT NULL)",
  // late: null until its checks were read, then the names of those that had not ended well when it merged, those the repository requires first
  `CREATE TABLE IF NOT EXISTS merges (id TEXT PRIMARY KEY, repo TEXT NOT NULL, number INTEGER NOT NULL, opened INTEGER NOT NULL, closed INTEGER NOT NULL,
    merged INTEGER NOT NULL, late TEXT)`,
  "CREATE INDEX IF NOT EXISTS merges_closed ON merges (closed)",
  "CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)",
];
/** Whoever takes a command reports back within this time, or somebody else may take it. */
export const COMMAND_LEASE = 5 * 60_000;
/** A run nobody told the ledger about, and that ended longer ago than this, is not started again. */
const HISTORY = 2 * 3_600_000;
/** Ended records, old events and old audit lines are kept this long. */
export const KEEP = 90 * DAY;
const ORDER = { waiting: 0, running: 1, completed: 2 };

export class Ledger {
  /** act: the kinds whose repairs are carried out. For the others the ledger only writes down what it would do. wakeIn: where it may comment to wake a chat, null for everywhere. */
  constructor(store, { act = [], wakeIn = null } = {}) {
    this.sql = store.sql;
    this.tx = store.tx;
    this.act = new Set(act);
    this.wakeIn = wakeIn && new Set(wakeIn);
    for (const q of SCHEMA) this.sql(q);
  }

  // ---- reading ----
  row = (r) => r && { ...r, public: !!r.public, data: JSON.parse(r.data) };
  get(id) { return this.row(this.sql("SELECT * FROM records WHERE id = ?", id ?? null)[0]); }
  where(clause, ...values) { return this.sql(`SELECT * FROM records WHERE ${clause}`, ...values).map(this.row); }
  meta(key) { return this.sql("SELECT value FROM meta WHERE key = ?", key)[0]?.value ?? null; }
  inbox() { return this.sql("SELECT i.record, i.at, i.line, r.public FROM inbox i JOIN records r ON r.id = i.record ORDER BY i.at").map((x) => ({ record: x.record, at: x.at, public: !!x.public, ...JSON.parse(x.line) })); }
  audit(record) { return record ? this.sql("SELECT at, record, what FROM audit WHERE record = ? ORDER BY n", record) : this.sql("SELECT at, record, what FROM audit ORDER BY n"); }
  commands(state) { return this.sql("SELECT * FROM commands WHERE state = ? ORDER BY at, rowid", state).map((c) => ({ ...c, args: JSON.parse(c.args) })); }

  /** When to look next: the earliest deadline, or the end of a lease on a command. Null when nothing is open. */
  next() {
    const a = this.sql("SELECT MIN(deadline) AS t FROM records WHERE deadline IS NOT NULL")[0].t, b = this.sql("SELECT MIN(lease) AS t FROM commands WHERE state = 'taken'")[0].t;
    return a === null ? b : b === null ? a : Math.min(a, b);
  }

  // ---- writing ----
  setMeta(key, value) { this.sql("INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value", key, String(value)); }
  count(key) { this.setMeta(key, Number(this.meta(key) ?? 0) + 1); }
  log(now, record, what) { this.sql("INSERT INTO audit (at, record, what) VALUES (?, ?, ?)", now, record, what); }

  /** The one way a record changes. A state that is not over needs a deadline, or the change is refused. */
  put(now, r) {
    if (!ENDED.has(r.state) && !Number.isFinite(r.deadline)) throw new Error(`${r.id}: a ${r.kind} that is ${r.state} needs a deadline`);
    const old = this.get(r.id);
    const deadline = ENDED.has(r.state) ? null : Math.round(r.deadline);
    const since = old && old.state === r.state && old.cause === (r.cause ?? null) ? old.since : now;
    this.sql(`INSERT INTO records (id, kind, state, owner, waits_on, deadline, cause, attempt, public, data, version, since) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
      ON CONFLICT (id) DO UPDATE SET state = excluded.state, owner = excluded.owner, waits_on = excluded.waits_on, deadline = excluded.deadline, cause = excluded.cause,
      attempt = excluded.attempt, public = excluded.public, data = excluded.data, since = excluded.since, version = version + 1`,
    r.id, r.kind, r.state, r.owner ?? null, r.waits_on ?? null, deadline, r.cause ?? null, r.attempt ?? 0, r.public ? 1 : 0, JSON.stringify(r.data ?? {}), since);
    if (!old || old.state !== r.state) this.log(now, r.id, old ? `${old.state} -> ${r.state}` : `new, ${r.state}`);
    // healthy again: whatever was wrong is over, and so are the commands nobody carried out yet
    if (old?.cause && !r.cause) {
      this.log(now, r.id, `over: ${old.cause}`);
      this.sql("UPDATE commands SET state = 'not needed', result = 'the record is healthy again' WHERE record = ? AND state = 'queued'", r.id);
    }
    if (!r.cause || ENDED.has(r.state)) this.sql("DELETE FROM inbox WHERE record = ?", r.id);
    return this.get(r.id);
  }

  toInbox(now, record) {
    this.sql("INSERT INTO inbox (record, at, line) VALUES (?, ?, ?) ON CONFLICT (record) DO UPDATE SET line = excluded.line", record.id, now, JSON.stringify(inboxLine(record)));
  }

  /** The next repair of a record that is in trouble, or the inbox when there is none left. */
  repair(now, record) {
    const plan = REPAIRS[record.cause];
    const chat = record.kind === "chat", steps = chat ? plan.steps.slice(0, 1) : plan.steps; // a chat gets one comment, whatever the cause
    if (!this.act.has(record.kind) || (chat && this.wakeIn && !this.wakeIn.has(record.data.wake?.repo))) {
      this.log(now, record.id, `report only: ${record.cause}, would ${plan.steps[0]}`);
      return this.put(now, { ...record, deadline: now + DAY });
    }
    const tired = record.kind === "run" && (record.data.chain ?? 0) >= MAX_CHAIN;
    const expired = record.kind === "approval" && now >= record.data.expires;
    const nobody = plan.steps[0] === "wake" && !record.owner;
    const [day, woken] = (this.meta("wakes") ?? "").split(" "), today = new Date(now).toISOString().slice(0, 10), wakes = day === today ? Number(woken) : 0;
    const full = chat && record.attempt === 0 && wakes >= WAKES_PER_DAY && !this.sql("SELECT 1 FROM commands WHERE record = ? AND at >= ?", record.id, record.since).length;
    if (record.attempt >= steps.length || tired || expired || nobody || full) {
      // the dead-letter list is the inbox. Nothing is given up for ever: the repairs start again a day later.
      const again = record.kind === "approval" && !expired ? Math.min(record.data.expires, now + DAY) : now + DAY;
      const r = this.put(now, { ...record, state: expired ? "expired" : record.state, attempt: 0, deadline: again, data: chat ? { ...record.data, full } : record.data });
      this.log(now, r.id, `to the inbox: ${r.cause}`);
      this.toInbox(now, r);
      return r;
    }
    const action = plan.steps[record.attempt];
    // records with the same trouble and the same owner share one message
    const shared = action === "wake" ? this.where("cause = ? AND owner = ? AND attempt = ?", record.cause, record.owner, record.attempt) : [record];
    const key = action === "wake" ? `wake ${record.owner} ${record.cause} ${Math.min(...shared.map((r) => r.since))} ${record.attempt}` : `${action} ${record.id} ${record.cause} ${record.since} ${record.attempt}`;
    const args = action === "wake" ? { thread: record.owner, ...(this.get(record.owner)?.data.wake ?? {}), text: wakeText(shared), ...(chat ? { sign: record.data.sign } : {}) }
      : { repo: record.data.repo, workflow: record.data.workflow, run: record.data.run, limit: record.data.limit, inputs: record.data.inputs, partial: record.data.partial };
    const known = this.sql("SELECT 1 FROM commands WHERE key = ?", key).length > 0;
    if (!known) {
      this.sql("INSERT INTO commands (key, record, action, args, state, at) VALUES (?, ?, ?, ?, 'queued', ?)", key, record.id, action, JSON.stringify(args), now);
      this.log(now, record.id, `${record.cause}: ${action}`);
      if (chat) this.setMeta("wakes", `${today} ${wakes + 1}`);
    }
    let deadline = now + plan.first * 2 ** record.attempt;
    if (record.kind === "approval") deadline = Math.min(deadline, record.data.expires);
    return this.put(now, { ...record, attempt: record.attempt + 1, deadline });
  }

  /** A record is in trouble: note why, and start the first repair now. */
  trouble(now, record, state, cause) { return this.repair(now, this.put(now, { ...record, state, cause, attempt: 0, deadline: now })); }

  /** The alarm. Handles what is due, earliest first, and nothing else. */
  tick(now) {
    this.tx(() => {
      this.sql("UPDATE commands SET state = 'queued', lease = NULL WHERE state = 'taken' AND lease <= ?", now);
      for (const { id } of this.sql("SELECT id FROM records WHERE deadline <= ? ORDER BY deadline, id", now)) {
        const r = this.get(id);
        if (r.deadline === null || r.deadline > now) continue; // an earlier one in this round changed it
        // the work this timer starts is under way: nothing is late
        const busy = r.kind === "timer" ? this.where("kind = 'run' AND state IN ('waiting', 'running') AND deadline > ?", now).find((x) => x.data.workflow === r.data.workflow && x.data.scope === "full") : null;
        if (r.kind === "session") this.sessionLate(now, r);
        else if (busy) this.put(now, { ...r, state: "armed", cause: null, attempt: 0, deadline: busy.deadline });
        else if (r.cause) this.repair(now, r);
        else if (r.kind === "chat" && this.holdForLimit(now, r)) continue;
        // its chat is cut off with all the others, so nobody left it alone
        else if (r.kind === "pull" && this.get(`chat:${r.data.chat}`)?.data.held) this.put(now, { ...r, deadline: Math.max(this.get(`chat:${r.data.chat}`).deadline, now + WAKE_SPREAD) });
        else { const { state, cause } = expire(r); this.trouble(now, r, state, cause); }
      }
      this.prune(now);
    });
    return this.next();
  }

  /** Removes what is older than KEEP, once a day: it looks through whole tables. Events and audit lines are in the order of their time, so there it stops at the first one to keep. */
  prune(now) {
    const day = new Date(now).toISOString().slice(0, 10), old = now - KEEP;
    if (this.meta("pruned") === day) return;
    this.setMeta("pruned", day);
    for (const table of ["events", "audit"]) {
      const kept = this.sql(`SELECT rowid AS n FROM ${table} WHERE at >= ? ORDER BY rowid LIMIT 1`, old)[0];
      if (kept) this.sql(`DELETE FROM ${table} WHERE rowid < ?`, kept.n);
      else this.sql(`DELETE FROM ${table}`);
    }
    this.sql("DELETE FROM merges WHERE closed < ?", old);
    this.sql("DELETE FROM commands WHERE at < ? AND state NOT IN ('queued', 'taken')", old);
    this.sql("DELETE FROM records WHERE deadline IS NULL AND since < ?", old);
  }

  /**
   * A chat fell silent. When all of them did, that is one cause and not many: the usage limit. Waking each one would only fail, so they wait
   * on one record until the first of them shows life, or until no limit can last that long.
   */
  holdForLimit(now, chat) {
    const last = Number(this.meta("last_sign") ?? 0), owing = this.where("kind = 'chat' AND state = 'owes'");
    let limit = this.where("kind = 'limit' AND deadline IS NOT NULL")[0];
    if (!limit) {
      if (owing.length < TOGETHER || now - last < ALL_QUIET) return false;
      // the chat that was silent first is the one to try, if it comes to that
      const first = owing.sort((a, b) => a.data.sign - b.data.sign)[0];
      limit = this.put(now, { id: `limit:${last}`, kind: "limit", state: "suspected", owner: first.id, waits_on: "a sign of life from any chat", public: true, data: { name: `Usage limit? ${owing.length} chats are silent`, last }, deadline: last + LIMIT_WINDOW });
    }
    this.put(now, { ...chat, waits_on: "the usage limit, with all the others", data: { ...chat.data, held: true }, deadline: Math.max(limit.deadline, now) + WAKE_SPREAD });
    return true;
  }

  /** A chat works again, so the limit is over. Claude wakes the others itself; who is still silent after that is looked at alone. */
  limitOver(now) {
    for (const l of this.where("kind = 'limit' AND deadline IS NOT NULL")) this.put(now, { ...l, state: "done", cause: null });
    for (const c of this.where("kind = 'chat' AND state = 'owes'")) if (c.data.held) this.put(now, { ...c, waits_on: "its own next step", data: { ...c.data, held: false }, deadline: now + WAKE_SPREAD });
  }

  /** The chats behind the pull requests just seen. A chat owes a step while one of its pull requests is a draft or blocked. */
  seeChats(now, pulls, partly) {
    const chats = new Map();
    for (const p of pulls) if (/^[0-9a-f]{12}$/.test(p.chat ?? "") && Number.isFinite(p.sign)) chats.set(p.chat, [...(chats.get(p.chat) ?? []), { ...p, sign: Math.min(p.sign, now), record: this.get(`pull:${p.repo}#${p.number}`) }]);
    const last = Number(this.meta("last_sign") ?? 0), newest = Math.max(0, ...[...chats.values()].flat().map((p) => p.sign));
    if (newest > last) this.setMeta("last_sign", newest);
    // the sign must be newer than the silence. A look that comes late can bring an old one.
    if (this.where("kind = 'limit' AND deadline IS NOT NULL").some((l) => newest > l.data.last)) this.limitOver(now);
    for (const [chat, list] of chats) {
      const id = `chat:${chat}`, old = this.get(id), sign = Math.max(...list.map((p) => p.sign), old?.data.sign ?? 0);
      const owed = list.filter((p) => ["draft", "blocked"].includes(p.record?.state)), stuck = owed.find((p) => !p.waits), p = stuck ?? owed[0];
      const base = { id, kind: "chat", owner: id, public: true, data: { ...old?.data, sign } };
      if (!p) { if (old && !ENDED.has(old.state)) this.put(now, { ...base, state: "done" }); continue; }
      const { url, name } = p.record.data;
      Object.assign(base.data, { name: `Claude chat of ${name}`, url, wake: { repo: p.repo, pr: p.number } });
      if (!stuck) {
        const until = waitEnd(p.waits, sign);
        if (old?.state !== "waiting" || old.data.until !== until) this.put(now, { ...base, state: "waiting", waits_on: p.waits.what, data: { ...base.data, held: false, until }, deadline: until });
      } else if (old?.state !== "owes" || sign > old.data.sign) {
        // checks can turn red long after the last push, so its time starts when there was something to do
        this.put(now, { ...base, state: "owes", waits_on: "its own next step", data: { ...base.data, held: false }, deadline: Math.max(sign, p.record.data.entered) + CHAT_QUIET });
      }
    }
    // a chat with no open pull request left has nothing to do here. Not when some could not be read: it may be behind one of those.
    if (!partly) for (const r of this.where("kind = 'chat' AND deadline IS NOT NULL")) if (!chats.has(r.id.slice(5))) this.put(now, { ...r, state: "done", cause: null });
  }

  /**
   * A chat says what it does. Its record is not public and nothing repairs it: the ledger has no way to reach such a chat. Signals overtake
   * each other and can come twice, so only one that is newer than the last counts. Returns what happened.
   */
  signal(now, { chat, state, cause, at }) {
    return this.tx(() => {
      const day = new Date(now).toISOString().slice(0, 10), [d, n] = (this.meta("signals") ?? "").split(" "), used = d === day ? Number(n) : 0;
      if (used >= SIGNALS_PER_DAY) return { error: "too many signals today" };
      this.setMeta("signals", `${day} ${used + 1}`);
      const id = `session:${chat}`, old = this.get(id);
      // the question and the end of its turn leave the chat almost together, so the end may arrive first
      const late = state === "asked" && old?.state === "done" && old.data.sign - at < 60_000;
      if (old && at <= old.data.sign && !late) return { taken: 0 };
      const put = (change) => this.put(now, { id, kind: "session", owner: null, public: false, data: { sign: Math.max(at, old?.data.sign ?? 0) }, ...change });
      if (state === "stopped") {
        put({ state, cause, waits_on: cause === "rate_limit" ? "the usage limit" : "its next turn", deadline: cause === "rate_limit" ? at + LIMIT_WINDOW : at + SIGNAL_QUIET });
        if (cause === "rate_limit") this.setMeta("limit_hit", Math.max(at, Number(this.meta("limit_hit") ?? 0)));
        return { taken: 1 };
      }
      if (state === "working" || (state === "beat" && old?.state !== "asked")) put({ state: "working", waits_on: "its own next step", deadline: at + SIGNAL_QUIET });
      else if (state === "asked") put({ state, waits_on: "the owner", deadline: at + 7 * DAY });
      // a question stays open after the turn that asked it ends
      else if (old?.state === "asked") put({ state: "asked", waits_on: "the owner", deadline: old.deadline });
      else put({ state: "done" });
      // that a turn began proves nothing, because it can be cut off at once. The rest shows that Claude answered.
      if (state !== "working" && at > Number(this.meta("limit_hit") ?? 0) + AFTER_LIMIT) for (const s of this.where("kind = 'session' AND state = 'stopped' AND cause = 'rate_limit'")) this.put(now, { ...s, cause: "the limit is over", deadline: now + WAKE_SPREAD });
      return { taken: 1 };
    });
  }

  /** Such a chat is late. Silent is all that can be said. After a day more it is no news: the owner closed it, or it is given up. */
  sessionLate(now, r) {
    if (r.state === "asked" || r.state === "silent") this.put(now, { ...r, state: "done", cause: null });
    else this.put(now, { ...r, state: "silent", cause: "no sign of life", deadline: now + DAY });
  }

  /** How many chats do what, by their own word. */
  sessions() {
    const open = this.where("kind = 'session' AND deadline IS NOT NULL"), n = (f) => open.filter(f).length;
    return { working: n((r) => r.state === "working"), asked: n((r) => r.state === "asked"), limit: n((r) => r.state === "stopped" && r.cause === "rate_limit"), back: n((r) => r.state === "stopped" && r.cause !== "rate_limit"), silent: n((r) => r.state === "silent") };
  }

  /** Take in one event. The same id twice counts once. Returns false when it was known. */
  apply(event, now) {
    if (typeof event?.id !== "string" || !event.id || !Object.hasOwn(ON, event.type)) throw new Error(`not an event: ${String(event?.type)}`);
    return this.tx(() => {
      if (this.sql("SELECT 1 FROM events WHERE id = ?", event.id).length) return false;
      this.sql("INSERT INTO events (id, at) VALUES (?, ?)", event.id, now);
      // a clock that runs ahead must not push a deadline into the future
      ON[event.type].call(this, { ...event, at: Math.min(event.at ?? now, now) }, now);
      this.setMeta("last_event", now);
      return true;
    });
  }

  // ---- commands ----
  /** Hand out what is queued. Whoever takes it reports within COMMAND_LEASE. */
  take(now, max = 20) {
    return this.tx(() => this.commands("queued").slice(0, max).map((c) => {
      this.sql("UPDATE commands SET state = 'taken', lease = ? WHERE key = ?", now + COMMAND_LEASE, c.key);
      return { key: c.key, action: c.action, args: c.args };
    }));
  }

  /** state: done, not needed or failed. What the hands saw when they looked comes as events, not here. */
  report(now, { key, state, result }) {
    if (!["done", "not needed", "failed"].includes(state)) throw new Error("not a command state");
    this.tx(() => {
      const c = this.sql("SELECT record, action FROM commands WHERE key = ? AND state = 'taken'", key)[0];
      if (!c) return;
      this.sql("UPDATE commands SET state = ?, result = ?, lease = NULL WHERE key = ?", state, String(result ?? "").slice(0, 300), key);
      this.log(now, c.record, `${c.action}: ${state}${result ? ` (${String(result).slice(0, 200)})` : ""}`);
      const r = this.get(c.record);
      if (state === "not needed" && r?.cause && (c.action === "start" || r.kind === "chat")) this.settle(now, r);
      // no reason to wait for an effect that cannot come
      if (state === "failed" && r?.cause) this.put(now, { ...r, deadline: Math.min(r.deadline, now + 60_000) });
    });
  }

  /** Somebody else does the work already, which GitHub showed. */
  settle(now, r) {
    if (r.kind === "timer") this.put(now, { ...r, state: "armed", cause: null, attempt: 0, deadline: now + r.data.every + r.data.grace });
    // its chat is there, or its pull request is closed: the next look at what is open says which
    else if (r.kind === "chat") this.put(now, { ...r, state: "owes", waits_on: "its own next step", cause: null, attempt: 0, deadline: now + CHAT_QUIET });
    else this.put(now, { ...r, state: "done", cause: null });
  }

  /** What merged and whose checks nobody read yet. Older ones are let go: the job's search does not look back further (ledger/merges.mjs). */
  unread(now, max = 50) { return this.sql("SELECT repo, number FROM merges WHERE late IS NULL AND merged = 1 AND closed > ? ORDER BY closed LIMIT ?", now - BACK, max).map((r) => ({ ...r })); }

  /** How merges went in the last seven days, for each repository. late: those that did not wait for their checks. */
  mergeTable(now) {
    const by = new Map();
    for (const m of this.sql("SELECT * FROM merges WHERE merged = 1 AND closed > ? ORDER BY closed", now - 7 * DAY)) by.set(m.repo, [...(by.get(m.repo) ?? []), m]);
    return [...by].map(([repo, list]) => {
      const took = list.map((m) => m.closed - m.opened).sort((a, b) => a - b), n = took.length;
      return { repo, merged: n, middle: (took[(n - 1) >> 1] + took[n >> 1]) / 2, late: list.map((m) => ({ number: m.number, checks: JSON.parse(m.late ?? "[]") })).filter((m) => m.checks.length), unread: list.filter((m) => m.late === null).length };
    }).sort((a, b) => b.late.length - a.late.length || b.merged - a.merged);
  }

  /** For the outside watcher. Overdue means that the alarm did not fire. */
  health(now) {
    const due = this.sql("SELECT MIN(deadline) AS t FROM records WHERE deadline IS NOT NULL")[0].t;
    return { ok: due === null || due > now - 5 * 60_000, last_event: Number(this.meta("last_event")) || null, overdue_since: due !== null && due <= now ? due : null, missed_events: Number(this.meta("missed") ?? 0), inbox: this.inbox().filter((i) => i.public && !i.waits).map(({ title, link }) => ({ title, link })) };
  }
}

const NAMED = /^[\w.-]+\/[\w.-]+$/;
const run = (id) => `run:${id}`;
/** A later run that does, or did, all of this one's work. One that is done ended after it was created, so what ended before this one began (less an hour, for clocks that differ) is not read. */
const heirOf = (l, id, data) => [...l.where("kind = 'run' AND state IN ('waiting', 'running')"), ...l.where("kind = 'run' AND state = 'done' AND since >= ?", data.created - 3_600_000)].find((o) => o.id !== id && o.data.slot === data.slot && covers(o.data, data) && (o.state !== "done" || (o.data.good && o.data.created >= data.created)));

function seeRun(l, e, now) {
  const id = run(e.run), old = l.get(id);
  // Events overtake each other, so a run never goes back. Seeing it in the same state again is no news, and must not extend its time.
  if (old && (ENDED.has(old.state) || old.state === "lost" || ORDER[e.status] <= ORDER[old.state])) return false;
  const data = { ...old?.data, name: e.name ?? old?.data.name ?? e.workflow, repo: e.repo, partial: e.partial ?? old?.data.partial, workflow: e.workflow, run: e.run, slot: e.slot ?? e.workflow, scope: e.scope ?? old?.data.scope ?? "full", created: old?.data.created ?? e.created ?? e.at, good: e.conclusion === "success", limit: e.limit ?? old?.data.limit ?? RUN_LIMIT, url: e.url ?? old?.data.url };
  const r = { id, kind: "run", owner: e.workflow, public: e.public ?? old?.public ?? false, data };
  if (e.status !== "completed") {
    // the work of runs that were lost in this slot goes to this one, when it does all of it
    for (const lost of l.where("kind = 'run' AND state = 'lost'")) {
      if (lost.data.slot !== data.slot || !covers(data, lost.data)) continue;
      data.chain = Math.max(data.chain ?? 0, (lost.data.chain ?? 0) + 1);
      l.put(now, { ...lost, state: "done", cause: null });
      l.log(now, lost.id, `its work went to ${id}`);
    }
    l.put(now, e.status === "running" ? { ...r, state: "running", waits_on: "its own end", deadline: e.at + data.limit } : { ...r, state: "waiting", waits_on: `the slot ${data.slot}`, deadline: e.at + LINE_LIMIT });
    return true;
  }
  if (e.conclusion !== "cancelled" && e.conclusion !== "timed_out") { l.put(now, { ...r, state: e.conclusion === "success" ? "done" : "failed" }); return true; }
  // It did not do its work. Fine if another run that is open does all of it.
  const heir = heirOf(l, id, data);
  if (heir) { l.put(now, { ...r, state: "done" }); l.log(now, id, `${e.conclusion}, ${heir.id} does its work`); return true; }
  l.put(now, { ...r, state: "lost", waits_on: `another run in ${data.slot}`, deadline: now + LOST_GRACE });
  return true;
}

const thread = (l, e, now, change) => {
  const old = l.get(e.thread);
  return l.put(now, { id: e.thread, kind: "thread", owner: e.thread, public: e.public ?? old?.public ?? false, data: { ...old?.data, name: e.name ?? old?.data.name, url: e.url ?? old?.data.url, wake: e.wake ?? old?.data.wake }, ...change });
};
const check = (owner, name) => `check:${owner}:${name}`;
const approval = (l, e) => l.get(`approval:${e.approval}`);

/** What each event does. `this` is the ledger. */
const ON = {
  // A timer fired, or was set up. every: how often it should, grace: how late it may be.
  "timer.fired"(e, now) {
    const id = `timer:${e.timer}`, old = this.get(id);
    if (old && e.at <= (old.data.last ?? 0)) return; // older than what is known
    const data = { ...old?.data, name: e.timer, repo: e.repo ?? old?.data.repo, workflow: e.workflow ?? old?.data.workflow, partial: e.partial ?? old?.data.partial, every: e.every ?? old?.data.every, grace: e.grace ?? old?.data.grace ?? 0, last: e.at, url: e.url ?? old?.data.url };
    this.put(now, { id, kind: "timer", state: "armed", owner: data.workflow, waits_on: "its next beat", public: e.public ?? old?.public ?? false, data, deadline: e.at + data.every + data.grace });
  },
  "run.seen"(e, now) { seeRun(this, e, now); },
  // What GitHub shows now. A run that ended long ago, or before the ledger was there, is history: nothing is started again for it.
  "runs.compared"(e, now) {
    const first = this.meta("compared") === null;
    for (const r of e.runs) {
      const known = this.get(run(r.run));
      if (r.status === "completed" && !known && (first || now - r.at > HISTORY)) this.put(now, { id: run(r.run), kind: "run", state: "done", owner: r.workflow, public: !!r.public, data: { name: r.name, repo: r.repo, workflow: r.workflow, run: r.run, slot: r.workflow, scope: r.scope ?? "full", created: r.created ?? now, good: r.conclusion === "success", url: r.url } });
      // an event was on its way for a few minutes at most, and for a quiet run there is none
      else if (seeRun(this, { ...r, at: Math.min(r.at ?? now, now) }, now) && !first && !r.quiet && now - r.at > 10 * 60_000) { this.count("missed"); this.log(now, run(r.run), "an event was missed"); }
    }
    this.setMeta("compared", now);
  },
  // Every open pull request the merge job looked at in one run, and what it said. One it no longer names is merged or closed.
  "pulls.seen"(e, now) {
    if (!Array.isArray(e.pulls) || !e.pulls.length || e.at <= Number(this.meta("pulls") ?? 0)) return; // nothing read, or older than what is known
    this.setMeta("pulls", e.at);
    const open = new Set();
    for (const p of e.pulls) {
      if (p.public !== true || !NAMED.test(p.repo) || !Number.isSafeInteger(p.number)) throw new Error("not a public pull request");
      const name = `${p.repo}#${p.number}`, id = `pull:${name}`, old = this.get(id), why = String(p.why).slice(0, 200);
      // the merge job looked at it, and then it merged or closed. A run ends up to an hour after it looked.
      if (Number(this.sql("SELECT closed FROM merges WHERE id = ?", name)[0]?.closed) > e.at - 60 * 60_000) continue;
      open.add(id);
      if (p.verdict === "fail") continue; // the merge job could not read it this time
      const asks = p.waits && /\bowner\b/i.test(p.waits.what) && pullState(p.verdict, why) === "draft";
      const state = asks ? "owner" : pullState(p.verdict, why), data = { chat: p.chat ?? (p.unread ? old?.data.chat : undefined), entered: old?.state === state ? old.data.entered ?? e.at : e.at, sign: Number.isFinite(p.sign) ? Math.min(p.sign, now) : old?.data.sign ?? e.at, waits: p.unread ? old?.data.waits : p.waits, asks: asks && !/^the owner\.?$/i.test(p.waits.what) ? p.waits.what : undefined, name, repo: p.repo, pr: p.number, why, url: `https://github.com/${p.repo}/pull/${p.number}` };
      // the same state again gives it no more time, except that the owner may take as long as they like
      const same = old?.state === state && state !== "owner";
      // a step that a chat has to do is late when the chat did nothing here, whatever it does in its other pull requests
      const own = data.chat && ["draft", "blocked"].includes(state), late = !own ? e.at + PULL_LIMIT[state] : data.waits ? waitEnd(data.waits, data.sign) : Math.max(data.sign, data.entered) + LEFT_ALONE;
      const news = same && own && old.cause !== "failed by chance" && (data.sign !== old.data.sign || JSON.stringify(data.waits) !== JSON.stringify(old.data.waits)), keep = same && !news;
      const r = this.put(now, { id, kind: "pull", state, public: true, waits_on: data.asks ?? (state === "owner" ? `the owner: ${why}` : data.waits?.what ?? why), data, attempt: keep ? old.attempt : 0, cause: keep ? old.cause : null, deadline: keep ? old.deadline : late });
      if (state === "owner") this.toInbox(r.since, r);
      // red by chance: nobody has anything to fix, so it is stalled at once and not after a day
      const luck = state !== "blocked" ? null : p.chance === undefined && same ? old.data.chance ?? null : typeof p.chance === "string" ? p.chance.slice(0, 200) : null;
      if (luck) {
        const known = this.put(now, { ...r, waits_on: `a new try of ${luck}`, data: { ...r.data, chance: luck } });
        if (r.cause !== "failed by chance") this.trouble(now, known, state, "failed by chance");
      } else if (r.cause === "failed by chance") this.put(now, { ...r, cause: null, attempt: 0, deadline: now + PULL_LIMIT[state] });
    }
    for (const r of this.where("kind = 'pull' AND deadline IS NOT NULL")) if (!open.has(r.id)) this.put(now, { ...r, state: "closed", cause: null });
    this.seeChats(now, e.pulls.filter((p) => p.verdict !== "fail"), e.pulls.some((p) => p.verdict === "fail" || p.unread));
  },
  // Pull requests of public repositories that merged or closed, from a search. Only what is in it is closed: what is missing says nothing.
  "pulls.closed"(e, now) {
    for (const p of e.pulls) {
      if (p.public !== true || !NAMED.test(p.repo) || ![p.number, p.opened, p.closed].every(Number.isSafeInteger)) throw new Error("not a public pull request");
      const name = `${p.repo}#${p.number}`, closed = Math.min(p.closed, now), known = this.sql("SELECT closed FROM merges WHERE id = ?", name)[0];
      if (known && known.closed >= closed) continue;
      this.sql("INSERT INTO merges (id, repo, number, opened, closed, merged) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET closed = excluded.closed, merged = excluded.merged", name, p.repo, p.number, p.opened, closed, p.merged ? 1 : 0);
      const r = this.get(`pull:${name}`);
      if (!r || r.deadline === null) continue;
      this.put(now, { ...r, state: "closed", cause: null });
      // nobody wakes a chat for it. If the chat has more to do, the next look at what is open says so.
      const chat = this.get(`chat:${r.data.chat}`);
      if (chat?.deadline && chat.data.wake?.repo === p.repo && chat.data.wake.pr === p.number) this.put(now, { ...chat, state: "done", cause: null });
    }
  },
  // Which checks of a merged pull request had not ended well when it merged. None: it waited for all of them.
  "merges.read"(e) {
    for (const m of e.merges) if (Array.isArray(m.late)) this.sql("UPDATE merges SET late = ? WHERE id = ?", JSON.stringify(m.late.slice(0, 5).map((c) => ({ name: String(c.name).slice(0, 80), how: c.how === "red" ? "red" : "running", required: c.required === true }))), `${m.repo}#${m.number}`);
  },
  "thread.working"(e, now) { thread(this, e, now, { state: "working", waits_on: "the end of its turn", deadline: e.at + TURN_LEASE }); },
  // A turn ended. Either the work is done, or it names what it waits for and until when. Neither: it is stuck now.
  "thread.stopped"(e, now) {
    if (e.done) return void thread(this, e, now, { state: "done" });
    if (e.waits_on && Number.isFinite(e.until)) return void thread(this, e, now, { state: "waiting", waits_on: e.waits_on, deadline: e.until });
    this.trouble(now, thread(this, e, now, { state: "waiting", waits_on: "nothing", deadline: now }), "waiting", "stopped with nothing to wait for");
  },
  "thread.moved"(e, now) {
    thread(this, { ...e, wake: undefined }, now, { state: "moved" });
    thread(this, { thread: e.to, wake: e.wake, url: e.url, name: e.name, public: e.public }, now, { state: "working", waits_on: "the end of its turn", deadline: now + TURN_LEASE });
    // its checks still belong to the old conversation, which nobody will wake again
    const left = this.where("kind = 'check' AND owner = ? AND state IN ('armed', 'late', 'orphaned')", e.thread);
    for (const c of left) this.put(now, { ...c, state: "orphaned", owner: e.to, cause: "check left behind", attempt: 0, deadline: now });
    for (const c of left) this.repair(now, this.get(c.id));
  },
  "check.armed"(e, now) {
    // the same check, set up again by the conversation that now owns it
    for (const c of this.where("kind = 'check' AND state = 'orphaned' AND owner = ?", e.thread)) if (c.data.name === e.name) this.put(now, { ...c, state: "done", cause: null });
    this.put(now, { id: check(e.thread, e.name), kind: "check", state: "armed", owner: e.thread, waits_on: "its time", public: !!e.public, data: { name: e.name }, deadline: e.due + (e.grace ?? 10 * 60_000) });
  },
  "check.fired"(e, now) { const c = this.get(check(e.thread, e.name)); if (c) this.put(now, { ...c, state: "done", cause: null }); },
  // The owner is asked for something. nothing: what happens if they do nothing. where: a page that always works.
  "approval.asked"(e, now) {
    const old = approval(this, e);
    if (old?.state === "answered") return;
    if (!(e.expires > now)) throw new Error("an approval needs a link that still works");
    const data = { ...old?.data, title: e.title ?? old?.data.title, link: e.link, expires: e.expires, where: e.where ?? old?.data.where, nothing: e.nothing ?? old?.data.nothing };
    const r = this.put(now, { id: `approval:${e.approval}`, kind: "approval", state: "asked", owner: e.thread ?? old?.owner, waits_on: "the owner", public: e.public ?? old?.public ?? false, data, deadline: renewAt(now, e.expires) });
    this.toInbox(now, r);
  },
  "approval.answered"(e, now) { const a = approval(this, e); if (a) this.put(now, { ...a, state: "answered", cause: null }); },
};
export const EVENTS = Object.keys(ON);
