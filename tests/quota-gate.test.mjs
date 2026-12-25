import { test } from "node:test";
import assert from "node:assert/strict";
import { CALM, MAX_HOSTS, NAME, body, decide, describe, expression, gated, jumped, meets, pageVisits } from "../lib/quota-gate.mjs";

const at = (t) => new Date(`2026-12-25T${t}:00Z`);
const videos = { host: "videos.flisk.si", requests: 1523, share: 0.9 };

test("the scraper of Dec 25 opens the gate at 03:00, and the busy Workers of that day do not", () => {
  const before = { "flisk-videos": [5222, 32066, 197, 210, 190, 230, 268], fleet: [2088, 1669, 2100, 1900, 2000, 1800, 1750], "flisk-search": [9653, 10599, 9000, 8000, 7392, 6610, 7000] };
  assert.deepEqual(jumped({ "flisk-videos": 775, fleet: 100, "flisk-search": 300 }, before), []);
  assert.deepEqual(jumped({ "flisk-videos": 1523, fleet: 883, "flisk-search": 1039 }, before).map((w) => w.script), ["flisk-videos"]);
});
test("a jump of page visits is gated; Claude's connector calls, a skipped site and sign-in are left alone", () => {
  assert.deepEqual(Object.keys(decide({ suspects: [videos], now: at("03:00") }).next), ["videos.flisk.si"]);
  for (const [suspect, skip] of [[{ ...videos, share: 0.1 }, []], [videos, ["videos.flisk.si"]], [{ ...videos, host: "login.flisk.si" }, []], [{ ...videos, share: NaN }, []]]) {
    const d = decide({ suspects: [suspect], skip, now: at("03:00") });
    assert.deepEqual([d.next, d.left.length], [{}, 1]);
  }
});
test("a site stays gated for six hours, and longer while the crowd is still there", () => {
  const state = { "videos.flisk.si": at("03:00") };
  const open = (o) => Object.keys(decide({ state, ...o }).next).length === 1;
  assert.equal(open({ now: at("08:59"), challenged: {} }), true);
  assert.equal(open({ now: at("09:00"), challenged: {} }), false);
  assert.equal(open({ now: at("09:00"), challenged: { "videos.flisk.si": CALM } }), true);
  assert.equal(open({ now: at("09:00"), challenged: {}, suspects: [videos] }), true, "it still jumps");
  assert.equal(open({ now: at("09:00"), challenged: null }), true, "the checks could not be read");
  assert.equal(open({ now: at("03:15"), challenged: null, skip: ["videos.flisk.si"] }), false, "the owner took it out");
});
test("a site that is gated already keeps the time it began", () => {
  const d = decide({ suspects: [videos], state: { "videos.flisk.si": at("03:00") }, now: at("04:00") });
  assert.deepEqual([d.next["videos.flisk.si"], d.opened], [at("03:00"), []]);
});
test("more sites at once than the limit wait for a person", () => {
  const suspects = Array.from({ length: MAX_HOSTS + 1 }, (_, i) => ({ ...videos, host: `s${i}.flisk.si` }));
  const d = decide({ suspects, now: at("03:00") });
  assert.deepEqual([d.opened.length, d.left.length], [MAX_HOSTS, 1]);
});
test("the state survives in the rule's description, which stays under Cloudflare's 500 characters", () => {
  const state = Object.fromEntries(Array.from({ length: MAX_HOSTS }, (_, i) => [`a-very-long-name-for-a-site-${i}.flisk.si`, at("03:15")]));
  const text = describe(state);
  assert.ok(text.startsWith(NAME) && text.length < 500);
  assert.deepEqual(gated(text), state);
  assert.deepEqual([gated(NAME), gated()], [{}, {}]);
});
test("the check meets page visits, and never Claude, APIs, files or our own tools", () => {
  const chrome = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/145.0.0.0";
  for (const path of ["/", "/watch/x/y", "/search"]) assert.equal(meets({ path, userAgent: chrome }), true, path);
  for (const path of ["/mcp", "/mcp-lists/a.json", "/api/search", "/v1/x", "/badge/a", "/app.js", "/github/webhook", "/robots.txt", "/.well-known/x"]) assert.equal(meets({ path, userAgent: chrome }), false, path);
  assert.equal(meets({ path: "/", userAgent: "Claude-User" }), false);
  assert.equal(meets({ path: "/", userAgent: "flisk-safe-deploy" }), false);
  assert.equal(meets({ path: "/", userAgent: chrome, method: "POST" }), false);
});
test("a scraper with a real browser also loads files, which run no Worker and do not hide it (Dec 25, 18:10 UTC)", () => {
  const linux = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/159.0.0.0 Safari/537.36";
  const rows = [["/watch", 1238, "none"], ["/watched.js", 1233, "hit"], ["/favicon.ico", 1068, "hit"], ["/icon.svg", 1031, "hit"], ["/favicon.ico", 375, "none"], ["/", 308, "none"]]
    .map(([path, count, cache]) => ({ path, count, cache, userAgent: linux, method: "GET" }));
  assert.deepEqual(pageVisits(rows), { ran: 1546, met: 1546, share: 1 });
  const claude = [["/mcp", 2184, "POST"], ["/", 4, "GET"]].map(([path, count, method]) => ({ path, count, method, cache: "none", userAgent: method === "GET" ? linux : "Claude-User" }));
  assert.ok(pageVisits(claude).share < 0.01);
  assert.equal(pageVisits([]).share, 0);
});
test("the rule names only its sites, exempts /mcp, fits Cloudflare's limit, and matches nothing with no site", () => {
  const text = expression(["videos.flisk.si"]);
  assert.match(text, /^\(http\.host in \{"videos\.flisk\.si"\}\) and /);
  for (const part of ['not cf.client.bot', '"/mcp"', 'not ip.src.asnum in {399358 36459}', 'not starts_with(http.request.uri.path, "/api/")']) assert.ok(text.includes(part), part);
  assert.ok(expression(Array.from({ length: MAX_HOSTS }, (_, i) => i ? `a-very-long-name-for-a-site-${i}.flisk.si` : "videos.flisk.si")).length < 4096);
  assert.match(expression([]), /gel-gate\.invalid/);
  assert.throws(() => expression(['x"} or true or http.host in {"y.z']), /not a host name/);
});
test("the videos home page and hand-picked films stay open while videos is gated, and other sites have no such pages", () => {
  assert.ok(expression(["videos.flisk.si"]).includes('(not (http.host eq "videos.flisk.si" and (http.request.uri.path in {"/"} or starts_with(http.request.uri.path, "/watch/vimeo/"))))'));
  assert.ok(!expression(["tools.flisk.si"]).includes("vimeo"));
});
test("the public issue shows a site only by the name it is given", () => {
  const text = body({ "secret.flisk.si": at("03:00") }, null, () => "a private site");
  assert.ok(!text.includes("secret.flisk.si") && text.includes("a private site") && text.includes("not read"));
});
