import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { fliskSession } from "../templates/shared/flisk-session/flisk-session.js";

// The sign-in with OpenID Connect (flisk-sh/connectors ADR 0138 and 0140).
const b64u = (b) => Buffer.from(b).toString("base64url");
const keys = await crypto.subtle.generateKey("Ed25519", true, ["sign", "verify"]);
const NOW = 1_800_000_000_000;
const MINUTE = 60_000;
const SITE = "https://learn.example";
const LOGIN = "https://login.example";
const ZOE = { sub: `usr_${"a".repeat(32)}`, name: "Zoe", kind: "flisk" };
const ANN = { sub: `usr_${"b".repeat(32)}`, name: "ann", kind: "github", github_login: "ann", github_id: 42, github_created_at: "2020-01-02T03:04:05Z" };
const any = fliskSession({ slug: "learn", oidc: true, anyAccount: true });
const onlyGithub = fliskSession({ slug: "learn", oidc: true });

/** A login that answers what the test says. */
function login(answers = {}) {
  const asked = [];
  const say = { token: async () => new Response("", { status: 400 }), introspect: async () => Response.json({ active: true, sub: ZOE.sub }), revoke: async () => new Response(""), ...answers };
  return { asked, fetch: async (url, init) => { const path = new URL(url).pathname.slice(1); asked.push([path, Object.fromEntries(init.body)]); return say[path](); } };
}
const envWith = async (binding) => ({ PUBLIC_ORIGIN: SITE, SESSION_SECRET: "test-secret", LOGIN_PUBLIC_KEY: b64u(await crypto.subtle.exportKey("raw", keys.publicKey)), LOGIN_ORIGIN: LOGIN, LOGIN: binding });
async function idToken(claims, { alg = "EdDSA", key = keys.privateKey } = {}) {
  const body = `${b64u(JSON.stringify({ alg }))}.${b64u(JSON.stringify({ iss: LOGIN, aud: SITE, exp: NOW / 1000 + 60, auth_time: NOW / 1000 - 7200, ...claims }))}`;
  return `${body}.${b64u(await crypto.subtle.sign("Ed25519", key, new TextEncoder().encode(body)))}`;
}
const pair = (line) => line.split(";")[0];
const get = (path, cookie = "") => new Request(SITE + path, { headers: { cookie } });

/** Starts a sign-in and comes back. `more` changes the claims, `back` the address, `cookie` the cookie. */
async function signIn(auth, who, { more = {}, back = {}, token = {} } = {}) {
  const binding = login();
  const env = await envWith(binding);
  const res = await auth.start(get("/auth/start?next=/exam"), env);
  const to = new URL(res.headers.get("location"));
  binding.fetch = async (url, init) => { binding.asked.push(["token", Object.fromEntries(init.body)]); return Response.json({ access_token: "at-1", id_token: await idToken({ ...who, nonce: to.searchParams.get("nonce"), ...more }, token) }); };
  const q = new URLSearchParams({ code: "c1", state: to.searchParams.get("state"), iss: LOGIN, ...back });
  const done = await auth.done(get(`/auth/done?${q}`, pair(res.headers.get("set-cookie"))), env, NOW);
  return { to, env, binding, done };
}
async function signedIn(auth, who) {
  const { env, done } = await signIn(auth, who);
  const res = await auth.finish(env, done.user, done.next, NOW);
  return pair(res.headers.getSetCookie()[1]);
}

test("a whole sign-in with a code and PKCE, for a person without GitHub", async () => {
  const { to, binding, done } = await signIn(any, ZOE);
  assert.equal(to.origin + to.pathname, `${LOGIN}/authorize`);
  assert.deepEqual([to.searchParams.get("client_id"), to.searchParams.get("redirect_uri"), to.searchParams.get("code_challenge_method")], [SITE, `${SITE}/auth/done`, "S256"]);
  const [, form] = binding.asked[0];
  assert.equal(createHash("sha256").update(form.code_verifier).digest("base64url"), to.searchParams.get("code_challenge"));
  assert.equal(done.next, "/exam");
  const user = await any.read(get("/", await signedIn(any, ZOE)), await envWith(login()), NOW);
  assert.deepEqual(user, { login: null, id: null, user: ZOE.sub, name: "Zoe", kind: "flisk", since: NOW - 7200_000 });
});

test("a person with GitHub has both ids, and the day of the account right after the sign-in", async () => {
  const { done } = await signIn(onlyGithub, ANN);
  assert.equal(done.user.createdAt, ANN.github_created_at);
  const user = await onlyGithub.read(get("/", await signedIn(onlyGithub, ANN)), await envWith(login()), NOW);
  assert.deepEqual([user.login, user.id, user.user, user.kind], ["ann", 42, ANN.sub, "github"]);
});

test("a site that did not ask for it lets nobody in without GitHub", async () => {
  assert.equal((await signIn(onlyGithub, ZOE)).done.user, null);
  assert.equal(await onlyGithub.read(get("/", await signedIn(any, ZOE)), await envWith(login()), NOW), null);
});

test("an answer that is not for this sign-in is refused", async () => {
  const other = await crypto.subtle.generateKey("Ed25519", true, ["sign", "verify"]);
  for (const bad of [{ more: { nonce: "x" } }, { more: { aud: "https://other.example" } }, { more: { iss: "https://evil.example" } }, { more: { exp: NOW / 1000 } }, { more: { sub: "42" } }, { more: { kind: "admin" } }, { more: { github_id: 1, github_login: "x" } }, { back: { state: "x" } }, { back: { iss: "https://evil.example" } }, { token: { key: other.privateKey } }, { token: { alg: "none" } }]) {
    assert.equal((await signIn(any, ZOE, bad)).done.user, null, JSON.stringify(bad));
  }
});

test("a cookie from before the move is not a session any more", async () => {
  const old = pair(await fliskSession({ slug: "learn" }).cookie(await envWith(login()), { login: "ann", id: 42 }, NOW));
  assert.equal(await any.read(get("/", old), await envWith(login()), NOW), null);
});

test("login is asked once in 15 minutes, and always for something sensitive", async () => {
  const cookie = await signedIn(any, ZOE);
  const binding = login();
  const env = await envWith(binding);
  const check = (c, minutes, options) => any.check(get("/", c), env, options, NOW + minutes * MINUTE);
  assert.equal((await check(cookie, 14)).user.name, "Zoe");
  assert.equal(binding.asked.length, 0);
  await check(cookie, 1, { sensitive: true });
  assert.deepEqual(binding.asked, [["introspect", { client_id: SITE, token: "at-1" }]]);
  const { user, cookies } = await check(cookie, 15);
  assert.equal(user.name, "Zoe");
  assert.equal(binding.asked.length, 2);
  await check(pair(cookies[0]), 29);
  assert.equal(binding.asked.length, 2, "the new cookie remembers the answer");
  assert.match(cookies[0], new RegExp(`Max-Age=${30 * 86400 - 900}$`), "and does not live longer");
});

test("a new sign-in ends the one it replaces at login, and a failed one ends nothing", async () => {
  const old = await signedIn(any, ZOE);
  for (const [nonce, ended] of [[null, [["revoke", { client_id: SITE, token: "at-1" }]]], ["x", []]]) {
    const binding = login();
    const env = await envWith(binding);
    const res = await any.start(get("/auth/start"), env);
    const to = new URL(res.headers.get("location"));
    const other = binding.fetch;
    binding.fetch = async (url, init) => (String(url).endsWith("/token") ? Response.json({ access_token: "at-2", id_token: await idToken({ ...ANN, nonce: nonce ?? to.searchParams.get("nonce") }) }) : other(url, init));
    await any.done(get(`/auth/done?${new URLSearchParams({ code: "c", state: to.searchParams.get("state"), iss: LOGIN })}`, `${old}; ${pair(res.headers.get("set-cookie"))}`), env, NOW);
    assert.deepEqual(binding.asked, ended);
  }
});

test("a session that was ended elsewhere is over", async () => {
  const cookie = await signedIn(any, ZOE);
  for (const said of [{ active: false }, { active: true, sub: ANN.sub }]) {
    const { user, cookies, down } = await any.check(get("/", cookie), await envWith(login({ introspect: async () => Response.json(said) })), { sensitive: true }, NOW);
    assert.deepEqual([user, down], [null, undefined]);
    assert.match(cookies[0], /Max-Age=0$/);
  }
});

test("while login does not answer, pages go on for an hour and nothing sensitive does", async () => {
  const cookie = await signedIn(any, ZOE);
  for (const introspect of [async () => { throw new Error("down"); }, async () => new Response("{}", { status: 503 }), async () => new Response("<html>")]) {
    const env = await envWith(login({ introspect }));
    const at = (minutes, options) => any.check(get("/", cookie), env, options, NOW + minutes * MINUTE);
    assert.equal((await at(59)).user.name, "Zoe");
    for (const res of [await at(60), await at(1, { sensitive: true })]) assert.deepEqual(res, { user: null, cookies: [], down: true });
  }
});

test("signing out ends the session at login, and here also when login does not answer", async () => {
  const auth = fliskSession({ slug: "learn", oidc: true, anyAccount: true });
  const env0 = await envWith(login());
  const cookie = pair(await auth.cookie(env0, { login: null, id: null, user: ZOE.sub, name: "Zoe", kind: "flisk", token: "at-1" }));
  const binding = login();
  assert.match(await auth.end(get("/", cookie), await envWith(binding)), /Max-Age=0$/);
  assert.deepEqual(binding.asked, [["revoke", { client_id: SITE, token: "at-1" }]]);
  assert.match(await auth.end(get("/", cookie), await envWith(login({ revoke: async () => { throw new Error("down"); } }))), /Max-Age=0$/);
});

test("check() is only for a site with OpenID Connect", async () => {
  await assert.rejects(fliskSession({ slug: "learn" }).check(get("/"), await envWith(login())), /oidc/);
});
