// The ledger as a Cloudflare Worker with one Durable Object (docs/adr/0053), at https://gel.flisk.si/ledger.
//   GET  /ledger               status page           GET  /ledger/health              for the watcher in gel
//   POST /ledger/v1/events     { events: [...] }     POST /ledger/v1/commands/take    POST /ledger/v1/commands/report
//   POST /ledger/v1/token      { token, expires }    a GitHub token for one hour and for gel only, to ask gel for a run of ledger.yml
//   POST /ledger/v1/signals    what one Claude chat says about itself, closed while CHAT_KEY_SHA256 is empty (ledger/signals.mjs)
// The two halves: this Worker checks who is calling, the object keeps the records. One object, so what one record does to another is one
// transaction, and one alarm, set to the earliest deadline.
import { DurableObject } from "cloudflare:workers";
import { ROWS_FOR_PAGE, RowBudget } from "./budget.mjs";
import { Ledger } from "./engine.mjs";
import { githubKeys, sender } from "./identity.mjs";
import { isOff, offAnswer } from "./off.mjs";
import { page } from "./page.mjs";
import { receive } from "./signals.mjs";

const HEADERS = { "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'", "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "cache-control": "no-store", "strict-transport-security": "max-age=31536000" };
const answer = (body, status = 200) => Response.json(body, { status, headers: HEADERS });
/** The account shares 100,000 requests a day with every other Worker (docs/adr/0019). */
const PER_DAY = 10_000;
const MAX_BODY = 256 * 1024;
const BASE = "/ledger";
/** A command that nobody took is asked for again after this long. */
const NUDGE_MS = 3 * 60_000;

export class LedgerObject extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.rows = new RowBudget((q, ...values) => ctx.storage.sql.exec(q, ...values));
    this.ledger = new Ledger(
      { sql: this.rows.sql, tx: (fn) => ctx.storage.transactionSync(fn) },
      { act: String(env.ACT ?? "").split(",").filter(Boolean), wakeIn: String(env.WAKE_IN ?? "").split(",").filter(Boolean) },
    );
    this.rows.load(Date.now());
  }
  /** The last step of whatever used the storage: keeps the count of rows, and sets the alarm. */
  async plan() {
    const now = Date.now();
    this.rows.save(now);
    if (this.rows.spent(now)) return this.ctx.storage.setAlarm(this.rows.back(now));
    const due = this.ledger.next(), waiting = this.ledger.commands("queued").length ? now + NUDGE_MS : null;
    const next = due === null || waiting === null ? due ?? waiting : Math.min(due, waiting);
    if (next === null) await this.ctx.storage.deleteAlarm();
    else await this.ctx.storage.setAlarm(Math.max(next, now + 1000));
  }
  async alarm() {
    if (isOff(this.env)) return; // an alarm that was set before the switch-off ends here
    if (this.rows.spent(Date.now())) return this.plan();
    this.ledger.tick(Date.now()); await this.nudge(); await this.plan();
  }
  /** Commands are carried out by a job in gel. When none is about to run, ask for one. */
  async nudge() {
    const now = Date.now(), { token, expires } = (await this.ctx.storage.get("token")) ?? {};
    if (!this.ledger.commands("queued").length || now - Number(this.ledger.meta("nudged") ?? 0) < NUDGE_MS - 5000) return;
    this.ledger.setMeta("nudged", now);
    if (!token || expires <= now) return this.ledger.log(now, null, "no token to ask gel for a run: the command waits for the next event");
    try {
      const res = await fetch("https://api.github.com/repos/flisk-sh/gel/dispatches", {
        method: "POST", redirect: "manual", signal: AbortSignal.timeout(10_000), body: JSON.stringify({ event_type: "ledger" }),
        headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "content-type": "application/json", "user-agent": "flisk-sh-gel-ledger", "x-github-api-version": "2022-11-28" },
      });
      if (!res.ok) this.ledger.log(now, null, `gel refused a run: ${res.status}`);
    } catch (e) { this.ledger.log(now, null, `gel could not be asked for a run: ${e.name}`); }
  }
  async token({ token, expires }) {
    const now = Date.now();
    if (!/^ghs_[\w.-]{20,1000}$/.test(token ?? "") || !(expires > now && expires <= now + 3_700_000)) return { error: "not a token for one hour" };
    await this.ctx.storage.put("token", { token, expires });
    return { ok: true };
  }
  /** Counts one request. Says why not when the day's share of requests or rows is used up. */
  refused(now) {
    if (this.rows.spent(now)) return { error: "too many rows read today" };
    const day = new Date(now).toISOString().slice(0, 10), [d, n] = (this.ledger.meta("requests") ?? "").split(" ");
    const used = d === day ? Number(n) + 1 : 1;
    if (used > PER_DAY) return { error: "too many requests today" };
    this.ledger.setMeta("requests", `${day} ${used}`);
    return null;
  }
  async events(list) {
    const now = Date.now(), no = this.refused(now);
    if (no) return no;
    let taken = 0;
    const refused = [];
    for (const e of list) try {
      if (this.rows.spent(now)) throw new Error("too many rows read today");
      if (this.ledger.apply(e, now)) taken++;
    } catch (err) { refused.push(`${String(e?.id).slice(0, 80)}: ${err.message.slice(0, 200)}`); }
    this.ledger.tick(now);
    await this.plan();
    return { taken, refused, ...(list.some((e) => e?.type === "pulls.closed") ? { unread: this.ledger.unread(now) } : {}) };
  }
  async take() { const now = Date.now(), no = this.refused(now); if (no) return no; const commands = this.ledger.take(now); await this.plan(); return { commands }; }
  async report(r) { const now = Date.now(), no = this.refused(now); if (no) return no; this.ledger.report(now, r); await this.plan(); return { ok: true }; }
  async signal(s) { const now = Date.now(); if (this.rows.spent(now)) return { error: "too many rows read today" }; const out = this.ledger.signal(now, s); await this.plan(); return out; }
  /** What anyone may ask for. Null while it rests. */
  open(show) {
    const now = Date.now();
    if (this.rows.spent(now, ROWS_FOR_PAGE)) return null;
    const out = show(this.ledger, now);
    this.rows.save(now, 1000);
    return out;
  }
  health() { return this.open((ledger, now) => ledger.health(now)) ?? { ok: false, resting: true }; }
  page() { return this.open(page); }
}

const keys = githubKeys();

export default {
  async fetch(request, env) {
    const full = new URL(request.url).pathname;
    if (full !== BASE && !full.startsWith(`${BASE}/`)) return answer({ error: "not found" }, 404);
    const pathname = full.slice(BASE.length) || "/";
    if (isOff(env)) return offAnswer(request.method, pathname);
    const object = env.LEDGER.get(env.LEDGER.idFromName("one"));
    if (request.method === "GET" && pathname === "/") {
      const html = await object.page();
      return html === null ? new Response("The ledger has read its share of storage rows for today. This page is back after midnight UTC.\n", { status: 503, headers: { ...HEADERS, "content-type": "text/plain; charset=utf-8" } }) : new Response(html, { headers: { ...HEADERS, "content-type": "text/html; charset=utf-8" } });
    }
    if (request.method === "GET" && pathname === "/health") { const h = await object.health(); return answer(h, h.ok ? 200 : 503); }
    if (request.method !== "POST" || !pathname.startsWith("/v1/")) return answer({ error: "not found" }, 404);
    if (pathname === "/v1/signals") { const { status, body } = await receive(request, { hash: env.CHAT_KEY_SHA256, now: Date.now(), take: (s) => object.signal(s) }); return answer(body, status); }
    const may = await sender(request.headers.get("authorization"), { keys, now: Date.now() });
    if (!may) return answer({ error: "not found" }, 404);
    const text = await request.text();
    if (text.length > MAX_BODY) return answer({ error: "too large" }, 413);
    let body;
    try { body = JSON.parse(text || "{}"); } catch { return answer({ error: "not JSON" }, 400); }
    let out;
    if (pathname === "/v1/events") {
      if (!Array.isArray(body?.events) || body.events.length > 200) return answer({ error: "events: a list of at most 200" }, 400);
      if (body.events.some((e) => !may.includes(e?.type))) return answer({ error: "this workflow does not send that event" }, 403);
      out = await object.events(body.events);
    } else if (pathname === "/v1/token") {
      if (!may.includes("token")) return answer({ error: "not found" }, 404);
      out = await object.token(body);
      return answer(out, out.error ? 400 : 200);
    } else if (!may.includes("commands")) return answer({ error: "not found" }, 404);
    else if (pathname === "/v1/commands/take") out = await object.take();
    else if (pathname === "/v1/commands/report") out = await object.report(body);
    else return answer({ error: "not found" }, 404);
    return answer(out, out.error ? 429 : 200);
  },
};
