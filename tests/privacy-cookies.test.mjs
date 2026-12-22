// The cookie section of the generated privacy page: which names are cookies, and which lifetime belongs to which (flisk-sh/ship#77 review).
import { test } from "node:test";
import assert from "node:assert/strict";
import { collectFacts, factsHash } from "../guards/privacy-page/index.mjs";
import { render } from "../lib/fix-privacy-page.mjs";

const factsOf = (files) => collectFacts(["wrangler.toml", ...Object.keys(files)], (f) => files[f] ?? "");
const ATTRS = "Path=/; HttpOnly; Secure; SameSite=Lax";

// The shape of flisk-sh/ship: a constant lifetime in one file, a literal one in another, and command line flags in a script.
const SHIP = {
  "src/session.js": [
    "export const COOKIE = '__Host-ship_session';",
    "export const STATE_COOKIE = '__Host-ship_state';",
    "const WEEK = 7 * 24 * 3600;",
    "export async function sessionCookie(env, login, now = Date.now()) {",
    "  return `${COOKIE}=${body}.${await sign(env.SESSION_SECRET, body)}; " + ATTRS + "; Max-Age=${WEEK}`;",
    "}",
    "export const clearCookie = (name) => `${name}=; " + ATTRS + "; Max-Age=0`;",
  ].join("\n"),
  "src/index.js": [
    "import { COOKIE, STATE_COOKIE, sessionCookie, clearCookie } from './session.js';",
    "headers.append('set-cookie', `${STATE_COOKIE}=${state}; " + ATTRS + "; Max-Age=600`);",
    "headers.append('set-cookie', clearCookie(STATE_COOKIE));",
  ].join("\n"),
  "scripts/shot.mjs": "run(chrome, [`--screenshot=${out}`, `--user-data-dir=${dir}`]);\nenv.push(`BASE_URL=${url}`);\n",
};

test("a literal and a constant lifetime each belong to their own cookie", () => {
  assert.deepEqual(factsOf(SHIP).lifetimes, { "__Host-ship_session": ["7 days"], "__Host-ship_state": ["600 seconds"] });
});

test("command line flags and environment variables are not cookies", () => {
  assert.deepEqual(factsOf(SHIP).cookies, ["__Host-ship_session", "__Host-ship_state"]);
});

test("the page says the lifetime next to each cookie", () => {
  const page = render(factsOf(SHIP), { repo: "flisk-sh/ship", date: "2026-12-22" });
  assert.match(page, /- `__Host-ship_session`: kept for 7 days\n- `__Host-ship_state`: kept for 600 seconds\n/);
  assert.doesNotMatch(page, /--screenshot|BASE_URL/);
});

test("changing the constant makes the page stale", () => {
  const month = { ...SHIP, "src/session.js": SHIP["src/session.js"].replace("7 * 24", "30 * 24") };
  assert.deepEqual(factsOf(month).lifetimes["__Host-ship_session"], ["30 days"]);
  assert.notEqual(factsHash(factsOf(month)), factsHash(factsOf(SHIP)));
});

test("a helper that takes the name and the age is read call by call", () => {
  const src = "const COOKIE = 'fdr_s', STATE = 'fdr_state', DAYS = 14;\nconst cookie = (n, v, maxAge) => `${n}=${v}; " + ATTRS + "; Max-Age=${maxAge}`;\ncookie(COOKIE, encodeURIComponent(`${v}|${await mac(k, v)}`), DAYS * 86400);\ncookie(STATE, s, 600);\ncookie(STATE, '', 0);\n";
  assert.deepEqual(factsOf({ "src/auth.js": src }).lifetimes, { fdr_s: ["14 days"], fdr_state: ["600 seconds"] });
});

test("a default age and an age an importing file passes are both listed", () => {
  const files = {
    "src/session.js": "const COOKIE = 'x_sess';\nconst DAYS = 7;\nexport const ANON_DAYS = 90;\nexport async function makeSession(env, login, now = Date.now(), days = DAYS) {\n  return `${COOKIE}=${login}; " + ATTRS + "; Max-Age=${days * 86400}`;\n}\n",
    "src/index.js": "import { makeSession, ANON_DAYS } from './session.js';\nawait makeSession(env, login);\nawait makeSession(env, login, Date.now(), ANON_DAYS);\n",
  };
  const facts = factsOf(files);
  assert.deepEqual(facts.lifetimes, { x_sess: ["7 days", "90 days"] });
  assert.match(render(facts), /`x_sess`: kept for 7 days or 90 days/);
});

test("a lifetime the code does not show is not guessed", () => {
  const facts = factsOf({ "src/a.js": "h.append('set-cookie', `a_sess=${v}; Path=/; Max-Age=${env.TTL}`);\nh.append('set-cookie', `b_sess=${v}; Path=/; Max-Age=3600`);\n" });
  assert.deepEqual(facts.lifetimes, { b_sess: ["1 hour"] });
  assert.match(render(facts), /`a_sess`: lifetime not found in the code\n- `b_sess`: kept for 1 hour\n/);
});

test("a long generated line is read in linear time", () => {
  const start = Date.now();
  factsOf({ "src/data.js": `export const D = [${"'a=b',".repeat(40000)}];\n` });
  assert.ok(Date.now() - start < 2000);
});
