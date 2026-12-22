import { test } from "node:test";
import assert from "node:assert/strict";
import { CALLERS, DELETE, DELETES_PER_HOUR, MANY, personData, READ, secretIn } from "../templates/shared/person-data/person-data.js";

// The token file (service-jwt.js) needs a package, and is tested where it lives. This stand-in keeps its contract: a token is
// good for one caller, service, action and reason, and the answer names the person.
class ServiceJwtError extends Error { constructor(reason) { super(reason); this.reason = reason; } }
const jwt = {
  ServiceJwtError,
  callersWithKeys: (callers, env) => Object.fromEntries(Object.entries(callers).map(([k, v]) => [k, { ...v, keys: env.keys }])),
  serviceJwtOf: (req) => { const t = req.headers.get("authorization"); if (t && req.headers.has("origin")) throw new ServiceJwtError("origin"); return t; },
  verifyServiceJwt: async (raw, { callers, aud, action, now }) => {
    const t = JSON.parse(raw);
    const caller = callers[t.iss];
    const no = (ok, why) => { if (!ok) throw new ServiceJwtError(why); };
    no(caller, "unknown_caller"); no(caller.keys.includes(t.kid), "unknown_key"); no(t.aud === aud, "aud");
    no(t.scope === action && caller.actions.includes(action), "scope"); no(caller.why.includes(t.why), "why"); no(t.exp > now, "expired");
    return { iss: t.iss, login: t.login, action, why: t.why, jti: t.jti, exp: t.exp, ...(t.githubId && { githubId: t.githubId }) };
  },
};
const NOW = 1_800_000_000_000;
const SHIP = "https://ship.flisk.si";
let n = 0;
const token = (scope, over = {}) => JSON.stringify({ iss: "account", kid: "k1", aud: SHIP, login: "ana", githubId: 7, scope, why: "person", jti: `j${++n}`, exp: NOW / 1000 + 60, ...over });
function service(over = {}) {
  const seen = new Set(), calls = [];
  const opts = {
    jwt, env: { keys: ["k1"] }, service: "ship", origin: SHIP, now: NOW,
    read: async (p) => { calls.push(["read", p]); return { projects: [{ repo: "ana/shop" }], keys: [{ provider: "x", has_key: true, key_added_at: "2026-12-01" }] }; },
    remove: async (p) => { calls.push(["remove", p]); return { status: "completed", stays: [{ what: "your public name", why: "so nobody else takes it", until: "2027-01-21" }] }; },
    firstUse: async ({ jti }) => !seen.has(jti) && Boolean(seen.add(jti)),
    countDelete: async () => 1, ...over,
  };
  const ask = async (method, t, path = "/person-data", headers = {}) => {
    const res = await personData(new Request(SHIP + path, { method, headers: { ...(t && { authorization: t }), ...headers } }), opts);
    return res && { status: res.status, cache: res.headers.get("cache-control"), body: await res.json() };
  };
  return { calls, ask };
}
// Runs with the log caught: [result, lines].
async function logged(run) {
  const kept = { log: console.log, warn: console.warn, error: console.error }, lines = [];
  for (const k of Object.keys(kept)) console[k] = (line) => lines.push(line);
  try { return [await run(), lines]; } finally { Object.assign(console, kept); }
}

test("a download: the service, the time and the data, for the id in the token, never cached", async () => {
  const s = service();
  const got = await s.ask("GET", token(READ));
  assert.equal(got.status, 200);
  assert.equal(got.cache, "no-store");
  assert.equal(got.body.service, "ship");
  assert.equal(got.body.at, "2027-01-15T08:00:00.000Z");
  assert.deepEqual(got.body.data.projects, [{ repo: "ana/shop" }]);
  assert.deepEqual(s.calls, [["read", { login: "ana", githubId: 7 }]]);
});

test("a deletion says what stays and until when, and its token works once", async () => {
  const s = service();
  const t = token(DELETE);
  const [first] = await logged(() => s.ask("DELETE", t));
  assert.equal(first.body.status, "completed");
  assert.equal(first.body.stays[0].until, "2027-01-21");
  assert.equal((await s.ask("DELETE", t)).status, 401);
  assert.equal(s.calls.length, 1);
});

test("only account may ask, for the action of the route, with a GitHub id; nothing is read or deleted before that", async () => {
  assert.deepEqual(Object.keys(CALLERS), ["account"]);
  const s = service();
  const status = async (...a) => (await logged(() => s.ask(...a)))[0].status;
  assert.equal(await status("GET", null), 401);
  assert.equal(await status("DELETE", token(READ)), 401);
  assert.equal(await status("GET", token(DELETE)), 401);
  assert.equal(await status("DELETE", token(DELETE, { iss: "platform" })), 401);
  assert.equal(await status("DELETE", token(DELETE, { kid: "k9" })), 401);
  assert.equal(await status("DELETE", token(DELETE, { why: "cleanup" })), 401);
  assert.equal(await status("DELETE", token(DELETE, { aud: "https://fleet.flisk.si" })), 401);
  assert.equal(await status("DELETE", token(DELETE, { exp: NOW / 1000 - 1 })), 401);
  assert.equal(await status("DELETE", token(DELETE, { githubId: undefined })), 403);
  assert.equal(await status("DELETE", token(DELETE), "/person-data", { origin: "https://evil.example" }), 401);
  assert.equal(await status("POST", token(DELETE)), 405);
  assert.deepEqual(s.calls, []);
  assert.equal(await s.ask("GET", null, "/api/projects"), null, "other paths are not touched");
});

test("too many deletions in an hour are refused, and the log says it", async () => {
  const s = service({ countDelete: async () => DELETES_PER_HOUR + 1 });
  const [got, lines] = await logged(() => s.ask("DELETE", token(DELETE)));
  assert.equal(got.status, 429);
  assert.match(lines[0], /too many deletes/);
  assert.deepEqual(s.calls, []);
});

test("a stranger learns only whether there were many deletions, and nobody is counted or read", async () => {
  for (const [count, many] of [[0, false], [MANY - 1, false], [MANY, true]]) {
    const s = service({ recent: async () => count, countDelete: async () => assert.fail("counted") });
    const got = await s.ask("GET", null, "/person-data?check=limit");
    assert.equal(got.status, 200);
    assert.deepEqual(got.body, { service: "ship", many });
    assert.equal((await s.ask("DELETE", null, "/person-data?check=limit")).status, 401);
    assert.deepEqual(s.calls, []);
  }
  assert.equal((await service().ask("GET", null, "/person-data?check=limit")).status, 401, "a service that cannot say it");
  assert.ok(MANY < DELETES_PER_HOUR);
});

test("a failure or an unclear answer is never completed, and its reason stays in the log", async () => {
  for (const remove of [async () => { throw new Error("pod 1234 is\nstuck"); }, async () => undefined, async () => ({ status: "done", stays: [] }), async () => ({ status: "completed" })]) {
    const [got, lines] = await logged(() => service({ remove }).ask("DELETE", token(DELETE)));
    assert.equal(got.status, 502);
    assert.doesNotMatch(JSON.stringify(got.body), /1234/);
    assert.ok(!lines[0].includes("\\n"));
  }
});

test("a download with a secret in it is not sent, and the log names the field only", async () => {
  const [got, lines] = await logged(() => service({ read: async () => ({ keys: [{ key_enc: "abc" }] }) }).ask("GET", token(READ)));
  assert.equal(got.status, 500);
  assert.match(lines[0], /keys\[0\]\.key_enc/);
  assert.doesNotMatch(lines[0], /abc/);
  for (const bad of [{ token: "x" }, { refreshToken: "x" }, { a: { client_secret: "x" } }, { apiKey: "x" }, { password: "x" }, { credentials: { a: 1 } }]) assert.notEqual(secretIn(bad), null);
  for (const fine of [{ has_token: true }, { token: null }, { key_added_at: "2026-12-01" }, { tokens: 12 }, { name: "token" }, { secrets: [] }]) assert.equal(secretIn(fine), null);
});
