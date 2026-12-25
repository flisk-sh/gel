// The job that connects gel to the ledger, who the ledger lets in, and the alarm when it is silent (docs/adr/0053).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Ledger } from "../ledger/engine.mjs";
import { AUDIENCE, SENDERS, githubKeys, sender } from "../ledger/identity.mjs";
import { nodeStore } from "../ledger/node-store.mjs";
import { TIMERS, client, eventsOf, main } from "../ledger/tell.mjs";
import { wrong } from "../scripts/ledger-health.mjs";

const MIN = 60_000, NOW = Date.parse("2026-12-25T01:00:00Z");
const iso = (t) => new Date(t).toISOString();
const run = (over = {}) => ({ id: 7, run_attempt: 1, name: "Merge green agent PRs", event: "workflow_dispatch", path: ".github/workflows/merge-green.yml", status: "in_progress", conclusion: null, html_url: "https://github.com/flisk-sh/gel/actions/runs/7", created_at: iso(NOW - 5 * MIN), updated_at: iso(NOW), repository: { full_name: "flisk-sh/gel", private: false }, ...over });
const local = (l) => async (path, body) => {
  if (path === "events") { let taken = 0; for (const e of body.events) if (l.apply(e, NOW)) taken++; l.tick(NOW); return { taken, refused: [] }; }
  if (path === "commands/take") return { commands: l.take(NOW), compare: l.wantsCompare(NOW) };
  if (path === "commands/report") return l.report(NOW, body);
  return {};
};

test("a run of the merge job is a record and a beat, the other jobs are only a beat, and a job nobody watches is nothing", () => {
  assert.deepEqual(eventsOf(run()).map((e) => e.type), ["run.seen", "timer.fired"]);
  assert.equal(eventsOf(run())[0].at, NOW, "the time in line does not count as time in the slot");
  assert.deepEqual(eventsOf(run({ status: "completed", conclusion: "cancelled" })).map((e) => e.type), ["run.seen"]);
  assert.deepEqual(eventsOf(run({ name: "Heartbeat", path: ".github/workflows/heartbeat.yml", status: "completed", conclusion: "success" })).map((e) => e.type), ["timer.fired"]);
  assert.deepEqual(eventsOf(run({ path: ".github/workflows/ci.yml" })), []);
});

test("the first comparison learns what is there, and starts nothing for old cancelled runs", async () => {
  const l = new Ledger(nodeStore(), { act: ["run", "timer"] }), calls = [];
  const old = [run({ id: 3, status: "completed", conclusion: "cancelled", created_at: iso(NOW - 90 * MIN), updated_at: iso(NOW - 80 * MIN) }), run({ id: 2, status: "completed", conclusion: "success", updated_at: iso(NOW - 100 * MIN) })];
  const github = async (method, path) => { calls.push(`${method} ${path}`); return { workflow_runs: old }; };
  await main({ event: { workflow_run: run() }, github, ledger: local(l), say: () => {}, now: NOW });
  assert.equal(calls.length, 1);
  assert.deepEqual(l.where("kind = 'run'").map((r) => r.state).sort(), ["done", "done", "running"]);
  assert.equal(l.health(NOW).missed_events, 0);
  assert.equal(l.wantsCompare(NOW), false);
});

test("a late job that GitHub shows as running is not late, and nobody is told", async () => {
  const l = new Ledger(nodeStore(), { act: ["timer"] });
  l.apply({ id: "beat", type: "timer.fired", timer: "Heartbeat", repo: "flisk-sh/gel", workflow: "heartbeat.yml", ...TIMERS["heartbeat.yml"], at: NOW - 36 * MIN, public: true }, NOW - 36 * MIN);
  l.setMeta("compared", NOW);
  const github = async (method, path) => { assert.equal(method, "GET"); return path.endsWith("per_page=20") ? { workflow_runs: [run({ status: "waiting", path: ".github/workflows/heartbeat.yml" })] } : { state: "active" }; };
  await main({ event: {}, github, ledger: local(l), say: () => {}, now: NOW });
  assert.deepEqual([l.get("timer:Heartbeat").state, l.get("timer:Heartbeat").deadline], ["armed", NOW + 35 * MIN]);
});

test("a cancelled run is no loss when a later one already did the work", () => {
  const l = new Ledger(nodeStore(), { act: ["run"] });
  l.apply({ ...eventsOf(run({ id: 9, status: "completed", conclusion: "success" }))[0] }, NOW);
  l.apply({ ...eventsOf(run({ id: 8, created_at: iso(NOW - 9 * MIN), status: "completed", conclusion: "cancelled" }))[0] }, NOW);
  assert.equal(l.get("run:8.1").state, "done");
  assert.equal(l.commands("queued").length, 0);
});

test("only ledger.yml on main is let in", async () => {
  const pair = await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
  const jwk = { ...(await crypto.subtle.exportKey("jwk", pair.publicKey)), kid: "k" };
  const keys = githubKeys(async () => Response.json({ keys: [jwk] })), s = NOW / 1000;
  const good = { iss: "https://token.actions.githubusercontent.com", aud: AUDIENCE, exp: s + 300, nbf: s, repository: "flisk-sh/gel", ref: "refs/heads/main", workflow_ref: "flisk-sh/gel/.github/workflows/ledger.yml@refs/heads/main" };
  const ask = async (over = {}, head = { alg: "RS256", kid: "k" }, spoil = (t) => t) => {
    const text = [head, { ...good, ...over }].map((x) => Buffer.from(JSON.stringify(x)).toString("base64url")).join(".");
    const signature = Buffer.from(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", pair.privateKey, new TextEncoder().encode(text))).toString("base64url");
    return sender(`Bearer ${spoil(`${text}.${signature}`)}`, { keys, now: NOW });
  };
  assert.deepEqual(await ask(), SENDERS["ledger.yml"]);
  for (const over of [{ iss: "https://evil.example" }, { aud: "https://traces.flisk.si" }, { exp: s - 1 }, { nbf: s + 600 }, { repository: "flisk-sh/chat" }, { ref: "refs/pull/1/merge" }, { event_name: "pull_request_target" }, { workflow_ref: "flisk-sh/gel/.github/workflows/ci.yml@refs/heads/main" }, { workflow_ref: "flisk-sh/gel/.github/workflows/ledger.yml@refs/heads/x" }, { workflow_ref: "flisk-sh/gel/.github/workflows/toString@refs/heads/main" }]) assert.equal(await ask(over), null, JSON.stringify(over));
  assert.equal(await ask({}, { alg: "none", kid: "k" }), null);
  assert.equal(await ask({}, { alg: "RS256", kid: "other" }), null);
  assert.equal(await ask({}, undefined, (t) => t.slice(0, -8) + "AAAAAAAA"), null);
  for (const nothing of [null, "", "Bearer x.y.z", "Bearer a.b.c.d"]) assert.equal(await sender(nothing, { keys, now: NOW }), null);
});

test("the job sends its signed token to the ledger only, and stops when the ledger refuses", async () => {
  const seen = [];
  const fetcher = async (url, o) => { seen.push([url, o.headers.authorization]); return url.startsWith("https://token") ? Response.json({ value: "signed" }) : new Response("", { status: 404 }); };
  const ledger = client({ env: { ACTIONS_ID_TOKEN_REQUEST_URL: "https://token.example/?x=1", ACTIONS_ID_TOKEN_REQUEST_TOKEN: "ask" }, fetcher });
  await assert.rejects(ledger("events", {}), /the ledger answered 404 to events/);
  assert.deepEqual(seen, [[`https://token.example/?x=1&audience=${encodeURIComponent(AUDIENCE)}`, "Bearer ask"], [`${AUDIENCE}/v1/events`, "Bearer signed"]]);
});

test("the alarm: no answer, a late alarm, silence, and what waits in the inbox", () => {
  const fine = { ok: true, last_event: NOW - MIN, inbox: [] };
  assert.deepEqual(wrong(fine, NOW), []);
  assert.match(wrong(null, NOW)[0], /does not answer/);
  assert.match(wrong({ ...fine, ok: false }, NOW)[0], /did not handle/);
  assert.match(wrong({ ...fine, last_event: NOW - 121 * MIN }, NOW)[0], /No event/);
  assert.match(wrong({ ...fine, inbox: [{ title: "@all `x`", link: "https://github.com/a/b" }] }, NOW)[0], /^ all  x  \(https:\/\/redirect\.github\.com\/a\/b\)$/);
});

test("the workflow listens to the jobs the ledger times, by the names they have", () => {
  const text = readFileSync(".github/workflows/ledger.yml", "utf8");
  for (const file of Object.keys(TIMERS)) assert.ok(text.includes(readFileSync(`.github/workflows/${file}`, "utf8").match(/^name: (.+)$/m)[1]), file);
});

test("the event of the run that took the place may come a little later: nothing was lost", () => {
  const l = new Ledger(nodeStore(), { act: ["run"] });
  l.apply(eventsOf(run({ id: 8, status: "completed", conclusion: "cancelled" }))[0], NOW);
  l.tick(NOW);
  assert.equal(l.commands("queued").length, 0);
  l.apply(eventsOf(run({ id: 9, status: "pending" }))[0], NOW + MIN);
  l.tick(NOW + 5 * MIN);
  assert.equal(l.get("run:8.1").state, "done");
  assert.deepEqual([l.commands("queued"), l.audit().filter((a) => /run lost/.test(a.what))], [[], []]);
});
