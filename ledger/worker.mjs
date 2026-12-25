// The ledger as a Cloudflare Worker with one Durable Object (docs/adr/0053). Not deployed yet: that is step 3 of the ADR.
//   GET  /                     status page           GET  /health              for the watcher in gel
//   POST /v1/events            { events: [...] }     POST /v1/commands/take    POST /v1/commands/report
// The two halves: this Worker checks who is calling, the object keeps the records. One object, so what one record does to another is one
// transaction, and one alarm, set to the earliest deadline.
import { DurableObject } from "cloudflare:workers";
import { Ledger } from "./engine.mjs";
import { githubKeys, sender } from "./identity.mjs";
import { page } from "./page.mjs";

const HEADERS = { "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'", "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "cache-control": "no-store", "strict-transport-security": "max-age=31536000" };
const answer = (body, status = 200) => Response.json(body, { status, headers: HEADERS });
/** The account shares 100,000 requests a day with every other Worker (docs/adr/0019). */
const PER_DAY = 10_000;
const MAX_BODY = 256 * 1024;

export class LedgerObject extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.ledger = new Ledger(
      { sql: (q, ...values) => ctx.storage.sql.exec(q, ...values).toArray(), tx: (fn) => ctx.storage.transactionSync(fn) },
      { act: String(env.ACT ?? "").split(",").filter(Boolean) },
    );
  }
  async plan() {
    const next = this.ledger.next();
    if (next === null) await this.ctx.storage.deleteAlarm();
    else await this.ctx.storage.setAlarm(Math.max(next, Date.now() + 1000));
  }
  async alarm() { this.ledger.tick(Date.now()); await this.plan(); }
  spend(now) {
    const day = new Date(now).toISOString().slice(0, 10), [d, n] = (this.ledger.meta("requests") ?? "").split(" ");
    const used = d === day ? Number(n) + 1 : 1;
    if (used > PER_DAY) return false;
    this.ledger.setMeta("requests", `${day} ${used}`);
    return true;
  }
  async events(list) {
    const now = Date.now();
    if (!this.spend(now)) return { error: "too many requests today" };
    let taken = 0;
    const refused = [];
    for (const e of list) try { if (this.ledger.apply(e, now)) taken++; } catch (err) { refused.push(`${String(e?.id).slice(0, 80)}: ${err.message.slice(0, 200)}`); }
    this.ledger.tick(now);
    await this.plan();
    return { taken, refused };
  }
  async take() { const now = Date.now(); if (!this.spend(now)) return { error: "too many requests today" }; const commands = this.ledger.take(now); await this.plan(); return { commands }; }
  async report(r) { const now = Date.now(); if (!this.spend(now)) return { error: "too many requests today" }; this.ledger.report(now, r); await this.plan(); return { ok: true }; }
  health() { return this.ledger.health(Date.now()); }
  page() { return page(this.ledger, Date.now()); }
}

const keys = githubKeys();

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    const object = env.LEDGER.get(env.LEDGER.idFromName("one"));
    if (request.method === "GET" && pathname === "/") return new Response(await object.page(), { headers: { ...HEADERS, "content-type": "text/html; charset=utf-8" } });
    if (request.method === "GET" && pathname === "/health") { const h = await object.health(); return answer(h, h.ok ? 200 : 503); }
    if (request.method !== "POST" || !pathname.startsWith("/v1/")) return answer({ error: "not found" }, 404);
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
    } else if (!may.includes("commands")) return answer({ error: "not found" }, 404);
    else if (pathname === "/v1/commands/take") out = await object.take();
    else if (pathname === "/v1/commands/report") out = await object.report(body);
    else return answer({ error: "not found" }, 404);
    return answer(out, out.error ? 429 : 200);
  },
};
