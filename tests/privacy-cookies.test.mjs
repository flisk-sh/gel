// The cookie section of the generated privacy page: which names are cookies, and which lifetime belongs to which (flisk-sh/ship#77 review).
import { test } from "node:test";
import assert from "node:assert/strict";
import { collectFacts, factsHash } from "../house/flisk/privacy-page/index.mjs";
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
  assert.match(render(facts), /`a_sess`: GEL could not read how long it is kept\n- `b_sess`: kept for 1 hour\n/);
});

test("a long generated line is read in linear time", () => {
  const start = Date.now();
  factsOf({ "src/data.js": `export const D = [${"'a=b',".repeat(40000)}];\n` });
  assert.ok(Date.now() - start < 2000);
});

// The code GEL reads is not trusted: a small file must not hang or crash the job that reads every repo.
test("functions that call themselves and long products cannot hang the reader", () => {
  const self = `function f(n, a) { ${"f(n, a * a); ".repeat(40)} return \`\${n}=x; Path=/; Max-Age=\${a}\`; }\nf('a_b', 60);`;
  const product = `function f(a = 2) { return \`x_y=1; Path=/; Max-Age=\${${Array(12).fill("a").join(" * ")}}\`; }\n${Array.from({ length: 20 }, (_, i) => `f(${i + 2});`).join("\n")}`;
  const loop = "const A = B * B * B;\nconst B = A * A * A;\nh(`c_d=1; Path=/; Max-Age=${A}`);";
  const many = "const f = (n, v, a) => `${n}=${v}; Path=/; Max-Age=${a}`;\n".repeat(2000) + "f('a_b', x, 60);\n".repeat(2000);
  const start = Date.now();
  for (const src of [self, product, loop, many]) factsOf({ "src/a.js": src });
  assert.ok(Date.now() - start < 2000);
});

test("a hostile file does not hide the lifetime of another cookie", () => {
  const self = `function f(n, a) { ${"f(n, a * a); ".repeat(40)} return \`\${n}=x; Path=/; Max-Age=\${a}\`; }\nf('a_b', 60);`;
  assert.deepEqual(factsOf({ "src/a.js": self, ...SHIP }).lifetimes["__Host-ship_session"], ["7 days"]);
});

test("a cookie named like an object method is an ordinary cookie", () => {
  const facts = factsOf({ "src/a.js": "h('constructor=1; Path=/; Max-Age=60');\nh(`toString=1; Path=/; Max-Age=${env.X}`);\nh('__proto__=1; Path=/; Max-Age=1');\n" });
  const page = render(facts);
  assert.match(page, /`constructor`: kept for 60 seconds/);
  assert.match(page, /`toString`: GEL could not read how long it is kept/);
  assert.match(page, /`__proto__`: kept for 1 second\n/);
});

test("an impossible lifetime is not published", () => {
  assert.deepEqual(factsOf({ "src/a.js": `h('a_b=1; Path=/; Max-Age=${"9".repeat(400)}');` }).lifetimes, {});
});

test("only name characters reach the page: no markup from the code that is read", () => {
  const page = render(factsOf({ "src/a.js": "cookies.set('x_y](http://evil.test)', 1); const COOKIE = 'a_b<img src=x>'; h('__Host-ok=1; Path=/; Max-Age=60');" }));
  assert.match(page, /`__Host-ok`: kept for 60 seconds/);
  assert.doesNotMatch(page, /evil|<img/);
});

// flisk-sh/traces, host, grow and founder: the shared sign-in makes the names from a slug, and the page said that there was no cookie
test("the cookies of the shared Flisk sign-in are named, each with its lifetime", () => {
  const shared = "//   const auth = fliskSession({ slug: 'fleet' });\nexport function fliskSession({ slug, days = 30, donePath = '/auth/done' }) {\n  return slug;\n}\n";
  const use = (call, more = {}) => { const f = factsOf({ "src/flisk-session.js": shared, "src/auth.js": call, ...more }); return [f.cookies, f.lifetimes]; };
  const of = (name, days) => [[`__Host-flisk_${name}`, `__Host-flisk_${name}_state`], { [`__Host-flisk_${name}`]: [`${days} days`], [`__Host-flisk_${name}_state`]: ["600 seconds"] }];
  assert.deepEqual(use("export const auth = fliskSession({ slug: 'grow', days: 7, donePath: '/auth/done' });"), of("grow", 7));
  assert.deepEqual(use("const auth = fliskSession({\n  slug: 'account',\n});"), of("account", 30), "the default of the shared code");
  assert.deepEqual(use("import { DAYS } from './days.js';\nconst auth = fliskSession({ slug: 'traces', days: DAYS });", { "src/days.js": "export const DAYS = 14;" }), of("traces", 14));
  assert.deepEqual(use("// const auth = fliskSession({ slug: 'x' });"), [[], []], "a comment is not a call");
  // a length that can't be read is not guessed
  assert.deepEqual(use("const auth = fliskSession({ slug: 'x', days: Number(env.DAYS) });")[1], { "__Host-flisk_x_state": ["600 seconds"] });
});
