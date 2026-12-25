// What a Claude chat says about itself (docs/adr/0055): the way in, the records, and the plugin that sends it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Ledger } from "../ledger/engine.mjs";
import { SIGNALS_PER_DAY } from "../ledger/kinds.mjs";
import { nodeStore } from "../ledger/node-store.mjs";
import { page } from "../ledger/page.mjs";
import { readSignal, receive } from "../ledger/signals.mjs";

const MIN = 60_000, NOW = Date.parse("2026-12-25T12:00:00Z"), T = (s) => Date.parse(`2026-12-25T${s}Z`);
const KEY = "ab".repeat(32), HASH = createHash("sha256").update(KEY).digest("hex");
const id = (n) => String(n).padStart(16, "0");
const good = (more = {}) => ({ v: 1, chat: id(1), state: "working", cause: null, at: new Date(NOW).toISOString(), ...more });
const ledger = () => new Ledger(nodeStore(), { act: ["timer", "run"] });
const post = (body, key = KEY) => { const text = typeof body === "string" ? body : JSON.stringify(body); return new Request("https://gel.flisk.si/ledger/v1/signals", { method: "POST", body: text, headers: { "content-length": String(text.length), ...(key ? { authorization: `Bearer ${key}` } : {}) } }); };
const send = (l, body, { key = KEY, hash = HASH, now = NOW } = {}) => receive(post(body, key), { hash, now, take: (s) => l.signal(now, s) });
const said = (l, now, chat, state, cause = null) => l.signal(now, { chat: id(chat), state, cause, at: now });

test("a wrong key, no key, or a ledger with no key set: not found, and nothing is stored", async () => {
  const l = ledger();
  for (const [key, hash] of [["cd".repeat(32), HASH], [null, HASH], ["", HASH], [HASH, HASH], [KEY.toUpperCase(), HASH], [KEY, ""], [KEY, null], [KEY, "not a hash"]])
    assert.deepEqual(await send(l, good(), { key, hash }), { status: 404, body: { error: "not found" } });
  assert.deepEqual([l.where("1 = 1"), l.audit(), l.meta("signals")], [[], [], null]);
  assert.equal((await send(l, good())).status, 200);
  assert.equal(l.get(`session:${id(1)}`).state, "working");
});

test("anything but the five fields is refused, so content can't get in by mistake", async () => {
  const l = ledger();
  for (const bad of ["", "null", "[]", "{", { ...good(), title: "private" }, good({ chat: "a private name" }), good({ state: "a private word" }), good({ cause: "private" }), good({ state: "stopped", cause: "private" }), good({ state: "stopped" }), good({ v: 2 }), good({ at: "yesterday" }), good({ at: NOW })])
    assert.equal((await send(l, bad)).status, 400, JSON.stringify(bad));
  assert.equal((await send(l, " ".repeat(600))).status, 413);
  assert.deepEqual(l.where("1 = 1"), []);
});

test("an old signal that is sent again is refused, and the same one twice counts once", async () => {
  const l = ledger();
  assert.deepEqual((await send(l, good())).body, { taken: 1 });
  for (let i = 0; i < 5; i++) assert.deepEqual((await send(l, good())).body, { taken: 0 });
  assert.equal(l.audit(`session:${id(1)}`).length, 1);
  assert.equal((await send(l, good(), { now: NOW + 11 * MIN })).status, 400);
  assert.equal(readSignal(JSON.stringify(good({ at: new Date(NOW + 11 * MIN).toISOString() })), NOW), null, "nor one from the future");
  // overtaken on the way: the chat rests, and the older "working" doesn't bring it back
  said(l, NOW + MIN, 1, "rests");
  assert.deepEqual(l.signal(NOW + MIN, { chat: id(1), state: "beat", cause: null, at: NOW + 1000 }), { taken: 0 });
  assert.equal(l.get(`session:${id(1)}`).state, "done");
});

test("a flood stops at the budget for the day, and the jobs in gel are still heard", async () => {
  const l = ledger();
  let taken = 0, refused = 0;
  for (let i = 0; i < SIGNALS_PER_DAY + 500; i++) if (l.signal(NOW + i, { chat: id(i % 50), state: "beat", cause: null, at: NOW + i }).error) refused++; else taken++;
  assert.deepEqual([taken, refused], [SIGNALS_PER_DAY, 500]);
  assert.equal((await send(l, good({ chat: id(99) }))).status, 429);
  assert.equal(l.get(`session:${id(99)}`), undefined);
  assert.ok(l.audit().length < 100, "a sign of life writes no line");
  assert.equal(l.apply({ id: "beat", type: "timer.fired", timer: "heartbeat", every: 15 * MIN, grace: 5 * MIN, at: NOW, public: true }, NOW), true);
  assert.deepEqual(said(l, NOW + 24 * 60 * MIN, 1, "working"), { taken: 1 }, "the next day starts at zero");
});

test("working, asked, resting and silent chats, and the page shows numbers only", () => {
  const l = ledger();
  for (const c of [1, 2, 3, 4]) said(l, NOW, c, "working");
  said(l, NOW + MIN, 1, "asked"); said(l, NOW + MIN + 1, 1, "rests"); // its question stays open
  said(l, NOW + MIN, 2, "rests");
  // the end of the turn arrived before the question
  said(l, NOW + MIN + 50, 4, "rests"); l.signal(NOW + MIN + 90, { chat: id(4), state: "asked", cause: null, at: NOW + MIN });
  l.tick(NOW + 29 * MIN);
  assert.deepEqual(l.sessions(), { working: 1, asked: 2, limit: 0, back: 0, silent: 0 });
  l.tick(NOW + 31 * MIN);
  assert.deepEqual(l.sessions(), { working: 0, asked: 2, limit: 0, back: 0, silent: 1 });
  const html = page(l, NOW + 31 * MIN);
  assert.match(html, /0 working, 2 wait for the owner, 0 stopped by the usage limit, 0 cut off and expected back, 1 stalled/);
  assert.match(html, /Nothing is stalled\. Open pieces of work: 0/);
  assert.doesNotMatch(html, /session:|0000000001|private work/);
  assert.deepEqual([l.commands("queued"), l.inbox()], [[], []], "nobody is woken and nothing is asked");
  said(l, NOW + 40 * MIN, 3, "beat");
  assert.equal(l.sessions().working, 1);
  l.tick(NOW + 40 * MIN + 31 * MIN); l.tick(NOW + 40 * MIN + 25 * 60 * MIN);
  assert.equal(l.sessions().silent, 0, "after a day it is no news");
});

test("the usage limit of 25 December, as the chats would have told it", () => {
  const l = ledger();
  const NIGHT = [["00:48:24", "03:13:46"], ["00:48:28", "03:13:46"], ["00:48:37", "03:14:47"], ["00:49:06", "03:14:52"], ["00:49:24", "03:13:36"]];
  NIGHT.forEach(([cut], i) => { said(l, T(cut) - 1000, i, "working"); said(l, T(cut), i, "stopped", "rate_limit"); });
  assert.equal(l.sessions().limit, 5, "known at once");
  // something starts a chat during the limit, and it is cut off again: that is no end of the limit
  said(l, T("02:52:34"), 1, "working"); said(l, T("02:52:35"), 1, "stopped", "rate_limit");
  l.tick(T("03:13:00"));
  assert.deepEqual(l.sessions(), { working: 0, asked: 0, limit: 5, back: 0, silent: 0 });
  // everybody comes back but the third
  NIGHT.forEach(([, back], i) => { if (i !== 2) { said(l, T(back), i, "working"); said(l, T(back) + 5000, i, "beat"); } });
  assert.deepEqual(l.sessions(), { working: 4, asked: 0, limit: 0, back: 1, silent: 0 });
  NIGHT.forEach((_, i) => { if (i !== 2) said(l, T("03:30:00"), i, "beat"); });
  l.tick(T("03:46:00"));
  assert.deepEqual(l.sessions(), { working: 4, asked: 0, limit: 0, back: 0, silent: 1 });
  assert.equal(l.get(`session:${id(2)}`).state, "silent");
});

/** Runs the plugin's own script the way Claude Code does, with `config` packed into it. */
async function hook(input, config, env = {}) {
  const dir = mkdtempSync(join(tmpdir(), "plugin-"));
  cpSync(new URL("../ledger/chat-plugin", import.meta.url), dir, { recursive: true });
  if (config) writeFileSync(join(dir, "config.json"), JSON.stringify(config));
  const started = Date.now(), p = spawn(process.execPath, [join(dir, "hooks/signal.mjs")], { env: { PATH: process.env.PATH, CLAUDE_CODE_REMOTE: "true", CLAUDE_CODE_REMOTE_SESSION_ID: "cse_1", CLAUDE_PLUGIN_DATA: dir, ...env } });
  let out = "";
  for (const s of [p.stdout, p.stderr]) s.on("data", (d) => { out += d; });
  p.stdin.on("error", () => {}); // it may be gone before it read everything
  p.stdin.end(JSON.stringify(input));
  const code = await new Promise((ok) => p.on("close", ok));
  return { code, out, ms: Date.now() - started };
}

test("the plugin: what goes out is what the ledger takes, and nothing else; with the ledger down the chat notices nothing", async (t) => {
  const got = [];
  let how = "ok";
  const server = createServer((q, r) => { let b = ""; q.on("data", (d) => { b += d; }).on("end", () => { got.push({ b, key: q.headers.authorization }); if (how === "ok") r.end("{}"); else if (how === "broken") { r.statusCode = 500; r.end("no"); } }); });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const url = `http://127.0.0.1:${server.address().port}/`, config = { url, key: KEY, only: null };
  const secret = { session_id: "PRIVATE", cwd: "/PRIVATE", prompt: "PRIVATE", last_assistant_message: "PRIVATE", error_details: "PRIVATE", tool_input: { command: "PRIVATE", update_type: "result" } };
  const events = [["UserPromptSubmit"], ["PostToolUse", { tool_name: "Bash" }], ["PostToolUse", { tool_name: "mcp__x__request_decision" }], ["PostToolUse", { tool_name: "mcp__x__post_message", tool_input: { update_type: "needs_you", text: "PRIVATE" } }], ["Stop"], ["StopFailure", { error: "rate_limit" }], ["StopFailure", { error: "PRIVATE" }]];
  const done = await Promise.all(events.map(([hook_event_name, more]) => hook({ ...secret, hook_event_name, ...more }, config)));
  assert.deepEqual(done.map(({ code, out }) => [code, out]), events.map(() => [0, ""]));
  const signals = got.map((g) => readSignal(g.b, Date.now()));
  assert.ok(signals.every(Boolean), "the ledger takes every one");
  assert.deepEqual(signals.map((s) => `${s.state} ${s.cause}`).sort(), ["asked null", "asked null", "beat null", "rests null", "stopped other", "stopped rate_limit", "working null"]);
  assert.ok(got.every((g) => !/PRIVATE|cse_1/.test(g.b) && g.key === `Bearer ${KEY}`));
  assert.equal(new Set(signals.map((s) => s.chat)).size, 1);

  // no key packed, a chat on the owner's own computer, a trial that is for another chat, an event that says nothing
  const before = got.length, stop = { hook_event_name: "Stop" };
  await Promise.all([hook(stop, null), hook(stop, { url, key: "" }), hook(stop, config, { CLAUDE_CODE_REMOTE: "" }), hook(stop, { ...config, only: "/no/such/file" }), hook({ hook_event_name: "SessionEnd" }, config)]);
  assert.equal(got.length, before);

  const off = await hook(stop, { ...config, url: "http://127.0.0.1:9/" });
  how = "broken"; const broken = await hook(stop, config);
  how = "silent"; const silent = await hook(stop, config);
  for (const r of [off, broken, silent]) assert.deepEqual([r.code, r.out], [0, ""]);
  assert.ok(silent.ms < 4500, `gave up after ${silent.ms} ms, before Claude Code's limit of five seconds`);
});

test("the repository holds no key, and the way in is closed until the owner opens it", () => {
  assert.match(readFileSync(new URL("../ledger/wrangler.toml", import.meta.url), "utf8"), /^CHAT_KEY_SHA256 = ""$/m);
  assert.throws(() => readFileSync(new URL("../ledger/chat-plugin/config.json", import.meta.url)));
});

test("packing makes a key that the printed line lets in, and never writes it into the repository", async () => {
  const pack = (...args) => execFileSync(process.execPath, [fileURLToPath(new URL("../ledger/chat-plugin/pack.mjs", import.meta.url)), ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  assert.throws(() => pack(fileURLToPath(new URL("../plugin.zip", import.meta.url))), /outside the repository/);
  const dir = mkdtempSync(join(tmpdir(), "pack-")), hash = pack(join(dir, "p.zip"), "--trial").match(/^CHAT_KEY_SHA256 = "([0-9a-f]{64})"\n$/)[1];
  const config = JSON.parse(execFileSync("unzip", ["-p", join(dir, "p.zip"), "config.json"], { encoding: "utf8" }));
  assert.equal(config.only, "/tmp/chat-signals-on");
  assert.equal((await send(ledger(), good(), { key: config.key, hash })).status, 200);
  const list = execFileSync("unzip", ["-l", join(dir, "p.zip")], { encoding: "utf8" });
  for (const f of [".claude-plugin/plugin.json", "hooks/hooks.json", "hooks/signal.mjs"]) assert.ok(list.includes(f), f);
});
