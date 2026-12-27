import { test } from "node:test";
import assert from "node:assert/strict";
import { fliskSession, safeNext, verifyLoginToken } from "../templates/shared/flisk-session/flisk-session.js";

const b64u = (b) => Buffer.from(b).toString("base64url");
const keys = await crypto.subtle.generateKey("Ed25519", true, ["sign", "verify"]);
const NOW = 1_800_000_000_000;
const env = { PUBLIC_ORIGIN: "https://fleet.example", SESSION_SECRET: "test-secret", LOGIN_PUBLIC_KEY: b64u(await crypto.subtle.exportKey("raw", keys.publicKey)), LOGIN_ORIGIN: "https://login.example" };
const auth = fliskSession({ slug: "fleet", days: 7 });
const ANN = { login: "ann", id: 42 };

async function token(claims = {}, key = keys.privateKey) {
  const payload = b64u(JSON.stringify({ ...ANN, aud: env.PUBLIC_ORIGIN, iat: NOW / 1000, exp: NOW / 1000 + 60, ...claims }));
  return `${payload}.${b64u(await crypto.subtle.sign("Ed25519", key, new TextEncoder().encode(payload)))}`;
}
const pair = (line) => line.split(";")[0];
const get = (path, cookie = "", headers = {}) => new Request(env.PUBLIC_ORIGIN + path, { headers: { cookie, ...headers } });
async function signedIn(user = ANN, e = env, now = NOW) { return pair(await auth.cookie(e, user, now)); }
/** Start a sign-in and return the state and its cookie. */
function started(path = "/auth/start?next=/keys") {
  const res = auth.start(get(path), env);
  const to = new URL(res.headers.get("location"));
  return { to, res, cookie: pair(res.headers.get("set-cookie")), s: new URL(to.searchParams.get("return")).searchParams.get("s") };
}

test("a whole sign-in: to login, back, and signed in on the page the person wanted", async () => {
  const { to, cookie, s } = started();
  assert.equal(to.origin + to.pathname, "https://login.example/start");
  assert.equal(to.searchParams.get("prompt"), null);
  const { user, next } = await auth.done(get(`/auth/done?s=${s}&flisk_token=${await token()}`, cookie), env, NOW);
  assert.deepEqual([user, next], [ANN, "/keys"]);
  const res = await auth.finish(env, user, next, NOW);
  assert.equal(res.headers.get("location"), "/keys");
  const [clear, session] = res.headers.getSetCookie();
  assert.match(clear, /^__Host-flisk_fleet_state=; .*Max-Age=0$/);
  assert.match(session, /^__Host-flisk_fleet=[^;]+; Path=\/; HttpOnly; Secure; SameSite=Lax; Max-Age=604800$/);
  assert.deepEqual(await auth.read(get("/", `other=1; ${pair(session)}`), env, NOW), { ...ANN, since: NOW });
});

test("switching asks for the account picker", () => {
  assert.equal(started("/auth/start?switch=1").to.searchParams.get("prompt"), "select_account");
});

test("signing in again asks for a real sign-in, not for a pick", () => {
  const { to } = started("/auth/start?again=1&switch=1&as=ann");
  assert.deepEqual([to.searchParams.get("prompt"), to.searchParams.get("login_hint")], ["login", "ann"]);
});

test("an account picked from login's list is as old as its real sign-in", async () => {
  const { cookie, s } = started();
  const since = async (auth_time) => {
    const { user, next } = await auth.done(get(`/auth/done?s=${s}&flisk_token=${await token({ auth_time })}`, cookie), env, NOW);
    const res = await auth.finish(env, user, next, NOW);
    return (await auth.read(get("/", pair(res.headers.getSetCookie()[1])), env, NOW)).since;
  };
  assert.equal(await since(NOW / 1000 - 7200), NOW - 7200_000);
  assert.equal(auth.isFresh({ ...ANN, since: await since(NOW / 1000 - 7200) }, 3600, NOW), false);
  assert.equal(await since(NOW / 1000 + 7200), NOW, "never in the future");
  for (const none of [undefined, "1", 1.5]) assert.equal(await since(none), NOW, "a login that does not say it yet");
});

test("a link can suggest the account, and only a GitHub name is passed on", () => {
  const hint = (path) => started(path).to.searchParams.get("login_hint");
  assert.equal(hint("/auth/start?switch=1&as=ben"), "ben");
  for (const path of ["/auth/start", "/auth/start?as=", "/auth/start?as=a%26b", `/auth/start?as=${"a".repeat(40)}`]) assert.equal(hint(path), null, path);
});

test("a sign-in this browser did not start is refused", async () => {
  const { cookie, s } = started();
  const t = await token();
  for (const [path, c] of [[`/auth/done?s=${s}&flisk_token=${t}`, ""], [`/auth/done?s=other&flisk_token=${t}`, cookie], [`/auth/done?flisk_token=${t}`, "__Host-flisk_fleet_state=."], [`/auth/done?s=${s}`, cookie]])
    assert.equal((await auth.done(get(path, c), env, NOW)).user, null, path);
});

test("only a genuine, unexpired token for this site is accepted", async () => {
  const other = await crypto.subtle.generateKey("Ed25519", true, ["sign", "verify"]);
  const check = (t, key = env.LOGIN_PUBLIC_KEY) => verifyLoginToken(t, key, env.PUBLIC_ORIGIN, NOW);
  assert.deepEqual(await check(await token()), ANN);
  assert.deepEqual(await check(await token({ created_at: "2020-01-02T03:04:05Z" })), { ...ANN, createdAt: "2020-01-02T03:04:05Z" });
  for (const bad of [await token({ aud: "https://ship.example" }), await token({ exp: NOW / 1000 }), await token({ exp: undefined }), await token({ login: "a b" }), await token({ id: "42" }), await token({ id: 0 }), await token({}, other.privateKey), `${await token()}.x`, `${await token()}.`, "x", "", null])
    assert.equal(await check(bad), null);
  assert.equal(await check(await token(), ""), null, "no key");
});

test("a changed, old, foreign or unsigned session cookie is nobody", async () => {
  const good = await signedIn();
  const [name, value] = [good.slice(0, good.indexOf("=")), good.slice(good.indexOf("=") + 1)];
  const [head, claims, sig] = value.split(".");
  const read = (v, e = env, now = NOW) => auth.read(get("/", `${name}=${v}`), e, now);
  assert.ok(await read(value));
  const bob = b64u(JSON.stringify({ ...JSON.parse(Buffer.from(claims, "base64url")), login: "bob", id: 7 }));
  const none = b64u('{"alg":"none"}');
  for (const bad of [`${head}.${bob}.${sig}`, `${none}.${claims}.${sig}`, `${none}.${claims}.`, `${head}.${claims}`, `${value}.x`, `${value}.`, "", "x.y.z"]) assert.equal(await read(bad), null, bad);
  assert.equal(await read(value, env, NOW + 7 * 86400_000), null, "expired");
  assert.equal(await read(value, { ...env, SESSION_SECRET: "another" }), null, "another secret");
  assert.equal(await read(value, { ...env, PUBLIC_ORIGIN: "https://ship.example" }), null, "another site");
  assert.equal(await read(value, { ...env, SESSION_SECRET: undefined }), null, "no secret");
});

test("a session is never signed without a secret or for something that is not a person", async () => {
  await assert.rejects(auth.cookie({ ...env, SESSION_SECRET: "" }, ANN));
  await assert.rejects(auth.cookie(env, { login: "ann", id: 0 }));
  assert.equal(auth.ready(env), true);
  assert.equal(auth.ready({ ...env, LOGIN_PUBLIC_KEY: "" }), false);
});

test("the way back is always a path of this site", () => {
  assert.equal(safeNext("/keys?a=1"), "/keys?a=1");
  for (const bad of ["//evil.example", "/\\evil.example", "/a\\b", "https://evil.example", "keys", "/a b", "/a\nb", "", null, undefined]) assert.equal(safeNext(bad), "/", String(bad));
  assert.equal(auth.failed(env, "//evil.example").headers.get("location"), "/");
});

test("a change must come from a page of this site", () => {
  const post = (headers) => auth.fromOurPages(new Request(`${env.PUBLIC_ORIGIN}/keys`, { method: "POST", headers }), env);
  assert.equal(post({ origin: env.PUBLIC_ORIGIN }), true);
  assert.equal(post({ referer: `${env.PUBLIC_ORIGIN}/keys` }), true);
  assert.equal(post({ origin: "https://pages.example", referer: `${env.PUBLIC_ORIGIN}/` }), false);
  assert.equal(post({ referer: `${env.PUBLIC_ORIGIN}.evil.example/` }), false);
  assert.equal(post({}), false);
});

test("a sign-in is fresh for an hour", async () => {
  const user = await auth.read(get("/", await signedIn()), env, NOW);
  assert.equal(auth.isFresh(user, 3600, NOW + 3599_000), true);
  assert.equal(auth.isFresh(user, 3600, NOW + 3600_000), false);
});

test("local http has no __Host- and no Secure, which need https", async () => {
  const local = { ...env, PUBLIC_ORIGIN: "http://localhost:8787" };
  const line = await auth.cookie(local, ANN, NOW);
  assert.match(line, /^flisk_fleet=/);
  assert.doesNotMatch(line, /Secure/);
  assert.match(auth.signOut(local), /^flisk_fleet=; .*Max-Age=0$/);
});
